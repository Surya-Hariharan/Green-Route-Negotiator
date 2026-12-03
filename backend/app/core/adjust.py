"""Cost/carbon factors and the four specialist agents' bounded adjustments."""

from app.core.models import AGENT_ROLES, ModeMetrics, RouteMetrics

# gCO2/km. car: CAFE-II ~113 x 1.4 real-world gap (ICCT). two_wheeler: ICCT FY20-21 38.2 x 1.2.
# bus: ICCT 2024 HDV well-to-wheel ~1000 / 40 passengers. metro: electrified rail proxy.
CARBON_G_PER_KM = {"car": 158.2, "two_wheeler": 45.8, "cycling": 0.0, "bus": 25.0, "metro": 15.0}
PETROL_INR_PER_L = 102.12
PETROL_GCO2_PER_L = 2310.0
# Fuel-only for car/two_wheeler (mileage implied by the carbon factor); flat per-km fares for transit.
COST_INR_PER_KM = {
    **{m: round(PETROL_INR_PER_L / (PETROL_GCO2_PER_L / CARBON_G_PER_KM[m]), 3) for m in ("car", "two_wheeler")},
    "cycling": 0.0, "bus": 1.5, "metro": 2.5,
}

TWO_WHEELER_DISCLOSURE = "Two-wheeler figures are estimates from Google's two-wheeler routing and fleet averages."
CACHE_DISCLOSURE = "Live Google Maps was unreachable -- serving a pre-recorded route for this exact trip."
TRANSIT_DISCLOSURE = "Simulated: transit time, path and fare are estimated from the road route, not a timetable."
CARPOOL_SUFFIX = " (Includes Co-op Savings)"
CARPOOL_INR_PER_KM = 3.0
CARPOOL_G_PER_KM = 113.0
_SOURCES = {
    "cache": "cached-fallback",
    "google-live": "google-maps",
    "cycling-estimated": "google-maps (estimated duration)",
    "simulated-transit": "simulated-transit",
}


def enrich(route: RouteMetrics) -> ModeMetrics:
    ok = route.mode in CARBON_G_PER_KM and route.distance_km is not None and route.duration_min is not None
    notes = [
        note for applies, note in (
            (route.mode == "two_wheeler", TWO_WHEELER_DISCLOSURE),
            (route.source == "cache", CACHE_DISCLOSURE),
            (route.source == "simulated-transit", TRANSIT_DISCLOSURE),
        ) if applies
    ]
    return ModeMetrics(
        mode=route.mode,
        distance_km=route.distance_km,
        duration_min=route.duration_min,
        estimated_cost_inr=round(route.distance_km * COST_INR_PER_KM[route.mode], 2) if ok else None,
        estimated_carbon_g=round(route.distance_km * CARBON_G_PER_KM[route.mode], 2) if ok else None,
        available=ok,
        routing_source=_SOURCES.get(route.source, "unavailable") if ok else "unavailable",
        routing_disclosure=" ".join(notes) or None,
        route_geometry=route.geometry,
        stops=route.stops,
        traffic_segments=route.traffic_segments,
    )


ACCESS_EGRESS_MIN = {"car": 4.0, "two_wheeler": 1.5, "cycling": 0.5}
OWNERSHIP_UPLIFT = {"car": 0.6, "two_wheeler": 0.35}
CYCLING_WEAR_INR = 1.0
AQI_EXPOSURE_COEFF = {"car": 0.15, "two_wheeler": 0.8, "cycling": 1.3}
AQI_CLEAN, AQI_SEVERE, AQI_FACTOR_CAP = 50.0, 250.0, 1.5
RAIN_DELAY_MIN = {"two_wheeler": 15.0, "cycling": 10.0}
MAX_RELATIVE_ADJUSTMENT = 0.6
MIN_ABSOLUTE_CAP = {"duration_min": 5.0, "estimated_cost_inr": 3.0, "estimated_carbon_g": 50.0}
_DECIMALS = {"duration_min": 3, "estimated_cost_inr": 2, "estimated_carbon_g": 2}


def aqi_factor(aqi: float | None) -> float:
    if aqi is None or aqi <= AQI_CLEAN:
        return 0.0
    return min((aqi - AQI_CLEAN) / (AQI_SEVERE - AQI_CLEAN), AQI_FACTOR_CAP)


def _propose(metrics: dict[str, ModeMetrics], aqi: float | None, weather: dict | None) -> list[dict]:
    out: list[dict] = []

    def add(agent: str, mode: str, channel: str, delta: float, reason: str) -> None:
        out.append({"agent": agent, "mode": mode, "channel": channel, "delta": delta, "reason": reason})

    usable = {k: m for k, m in metrics.items() if m.usable}
    for mode in usable:
        if minutes := ACCESS_EGRESS_MIN.get(mode):
            add("speed", mode, "duration_min", minutes,
                f"Routing gives in-vehicle time only; {mode} needs ~{minutes:g} min more for parking and walking.")
    for mode, m in usable.items():
        if mode == "cycling":
            add("cost", mode, "estimated_cost_inr", CYCLING_WEAR_INR,
                f"Cycling burns no fuel; Rs.{CYCLING_WEAR_INR:g} stands in for per-trip wear.")
        elif uplift := OWNERSHIP_UPLIFT.get(mode):
            add("cost", mode, "estimated_cost_inr", m.estimated_cost_inr * uplift,
                f"Fuel cost excludes parking, tolls and upkeep; +{uplift:.0%} adds a marginal share for {mode}.")
    if factor := aqi_factor(aqi):
        for mode, m in usable.items():
            if coeff := AQI_EXPOSURE_COEFF.get(mode):
                add("carbon", mode, "estimated_carbon_g", m.estimated_carbon_g * factor * coeff,
                    f"At AQI {aqi:g}, exposure rises with breathing rate and time outdoors ({mode}: {coeff:g}).")
    if weather and weather.get("is_raining"):
        for mode, m in metrics.items():
            if m.available and (delay := RAIN_DELAY_MIN.get(mode)):
                add("weather", mode, "duration_min", delay,
                    f"It is raining ({weather.get('description', 'Rain')}); +{delay:g} min for {mode} caution.")
    return out


def apply_agent_adjustments(
    metrics: dict[str, ModeMetrics], aqi: float | None = None, weather: dict | None = None
) -> tuple[dict[str, ModeMetrics], dict]:
    """Sum proposals per (mode, channel), clamp each sum, and apply. Returns (adjusted, audit trail)."""
    proposals = _propose(metrics, aqi, weather)
    totals: dict[tuple[str, str], float] = {}
    for p in proposals:
        key = (p["mode"], p["channel"])
        totals[key] = totals.get(key, 0.0) + p["delta"]

    adjusted, resolved = {}, []
    for mode, m in metrics.items():
        if not m.usable:
            adjusted[mode] = m
            continue
        update = {}
        for channel, decimals in _DECIMALS.items():
            base = getattr(m, channel)
            proposed = totals.get((mode, channel), 0.0)
            if proposed:
                cap = max(MAX_RELATIVE_ADJUSTMENT * abs(base), MIN_ABSOLUTE_CAP[channel])
                applied = max(-cap, min(cap, proposed))
                value = max(0.0, base + applied)
                resolved.append({
                    "mode": mode, "channel": channel,
                    "proposed_delta": round(proposed, 4), "applied_delta": round(applied, 4),
                    "was_clamped": applied != proposed,
                    "baseline_value": round(base, 4), "adjusted_value": round(value, 4),
                })
            else:
                value = base
            update[channel] = round(value, decimals)
        adjusted[mode] = m.model_copy(update=update)

    audit = {
        "agents_active": list(AGENT_ROLES),
        "proposals": [{**p, "delta": round(p["delta"], 4)} for p in proposals],
        "resolved": resolved,
    }
    return adjusted, audit


def apply_carpool_discount(metrics: dict[str, ModeMetrics]) -> dict[str, ModeMetrics]:
    car = metrics.get("car")
    if car is None or not car.usable or not car.distance_km:
        return metrics
    def minus(value: float, per_km: float) -> float:
        return max(0.0, round(value - round(car.distance_km * per_km, 2), 2))

    discounted = car.model_copy(update={
        "estimated_cost_inr": minus(car.estimated_cost_inr, CARPOOL_INR_PER_KM),
        "estimated_carbon_g": minus(car.estimated_carbon_g, CARPOOL_G_PER_KM),
        "routing_disclosure": (car.routing_disclosure or "") + CARPOOL_SUFFIX,
    })
    return {**metrics, "car": discounted}
