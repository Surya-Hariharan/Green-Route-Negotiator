"""The figures of a scenario: what traffic does to the routes, then the agents' adjustments."""

from app.core.adjust import apply_agent_adjustments, shared_car
from app.core.models import ModeMetrics, RateCard
from app.core.options import scale_ride, segments, total_minutes
from app.errors import DecisionFailureError

# Riding time multipliers under a surge. Cycling and metro do not queue in road traffic.
SURGE_FACTORS = {"car": 1.5, "two_wheeler": 1.3, "bus": 1.5}


def surged(raw: dict[str, ModeMetrics]) -> dict[str, ModeMetrics]:
    """Slow every mode that shares the road. Always applied to the unsurged routes, so it never stacks."""
    affected = {}
    for mode, factor in SURGE_FACTORS.items():
        m = raw.get(mode)
        if m is None or not m.usable or not m.legs:
            continue
        legs = scale_ride(m.legs, factor)
        points = (m.route_geometry or {}).get("coordinates")
        affected[mode] = m.model_copy(update={
            "legs": legs, "duration_min": total_minutes(legs),
            "traffic_segments": segments(points, ("heavy", "mild")) if points else m.traffic_segments,
        })
    if not affected:
        raise DecisionFailureError("this trip has no road route to apply a traffic surge to")
    return {**raw, **affected}


def figures(
    raw: dict[str, ModeMetrics], weather: dict | None, card: RateCard, shared_ride: bool
) -> tuple[dict[str, ModeMetrics], dict]:
    """Adjusted metrics and their audit trail, plus the shared car when a driver matched."""
    adjusted, audit = apply_agent_adjustments(raw, weather)
    if shared_ride and (car := adjusted.get("car")) and car.usable:
        adjusted["shared_car"] = shared_car(car, card)
    return adjusted, audit
