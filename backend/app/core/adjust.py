"""Cost and carbon factors, and bounded application of the agents' adjustments."""

from app.core import agents
from app.core.models import AGENT_ROLES, Conditions, Leg, ModeMetrics, RouteMetrics
from app.core.options import door_to_door, total_minutes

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
TRANSIT_DISCLOSURE = "Simulated: transit path, walking, waiting, ride time and fare are estimates, not a timetable."
SHARED_DISCLOSURE = "Shared car with a simulated commuter: pickup wait, fare and CO2 are estimates."
SHARED_PICKUP_MIN = 5.0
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
    legs = door_to_door(route) if ok else None
    return ModeMetrics(
        mode=route.mode,
        distance_km=route.distance_km,
        duration_min=total_minutes(legs) if legs else None,
        legs=legs,
        estimated_cost_inr=round(route.distance_km * COST_INR_PER_KM[route.mode], 2) if ok else None,
        estimated_carbon_g=round(route.distance_km * CARBON_G_PER_KM[route.mode], 2) if ok else None,
        available=ok,
        routing_source=_SOURCES.get(route.source, "unavailable") if ok else "unavailable",
        routing_disclosure=" ".join(notes) or None,
        route_geometry=route.geometry,
        stops=route.stops,
        traffic_segments=route.traffic_segments,
    )


MAX_RELATIVE_ADJUSTMENT = 0.6
MIN_ABSOLUTE_CAP = {"duration_min": 5.0, "estimated_cost_inr": 3.0, "estimated_carbon_g": 50.0}
_DECIMALS = {"duration_min": 3, "estimated_cost_inr": 2, "estimated_carbon_g": 2}


def apply_agent_adjustments(
    metrics: dict[str, ModeMetrics], weather: dict | None = None
) -> tuple[dict[str, ModeMetrics], dict]:
    """Sum proposals per (mode, channel), clamp each sum, and apply. Returns (adjusted, audit trail)."""
    proposals = agents.propose(metrics, Conditions(weather=weather))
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


def shared_car(car: ModeMetrics) -> ModeMetrics:
    """The car journey shared with a matched commuter: a pickup wait, a lower fare and a smaller CO2 share."""
    def minus(value: float, per_km: float) -> float:
        return max(0.0, round(value - round((car.distance_km or 0.0) * per_km, 2), 2))

    legs = [Leg(kind="wait", minutes=SHARED_PICKUP_MIN), *car.legs] if car.legs else None
    return car.model_copy(update={
        "mode": "shared_car", "legs": legs, "duration_min": round(car.duration_min + SHARED_PICKUP_MIN, 3),
        "estimated_cost_inr": minus(car.estimated_cost_inr, CARPOOL_INR_PER_KM),
        "estimated_carbon_g": minus(car.estimated_carbon_g, CARPOOL_G_PER_KM),
        "routing_disclosure": " ".join(filter(None, (car.routing_disclosure, SHARED_DISCLOSURE))),
    })
