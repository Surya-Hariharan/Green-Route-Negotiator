"""Door-to-door options: every mode is a list of legs, so their times compare like for like."""

from app.core.models import Leg, RouteMetrics

# All assumed, not measured.
PARK_MIN = {"car": 4.0, "two_wheeler": 1.5, "cycling": 0.5}
WAIT_MIN = {"bus": 7.0, "metro": 5.0}
WALK_KMH = 4.8
WALK_DETOUR = 1.3  # streets are longer than the straight line
UNKNOWN_STOP_WALK_KM = 0.4  # each end, where no station list covers the area


def segments(points: list, pattern: tuple[str, ...] = ("clear", "mild", "heavy")) -> list[dict]:
    """Illustrative traffic colouring; not live traffic data."""
    return [{"start_idx": i, "end_idx": i + 1, "level": pattern[i % len(pattern)]} for i in range(len(points) - 1)]


def walk(straight_km: float) -> Leg:
    km = straight_km * WALK_DETOUR
    return Leg(kind="walk", minutes=round(km / WALK_KMH * 60, 3), distance_km=round(km, 3))


def transit_legs(mode: str, walk_in: Leg, ride_min: float, ride_km: float, walk_out: Leg) -> list[Leg]:
    return [walk_in, Leg(kind="wait", minutes=WAIT_MIN[mode]),
            Leg(kind="ride", minutes=round(ride_min, 3), distance_km=ride_km), walk_out]


def door_to_door(route: RouteMetrics) -> list[Leg]:
    """Transit routes arrive with legs; a road route is the ride plus parking."""
    if route.legs:
        return route.legs
    ride = Leg(kind="ride", minutes=route.duration_min, distance_km=route.distance_km)
    parking = PARK_MIN.get(route.mode)
    return [ride, Leg(kind="park", minutes=parking)] if parking else [ride]


def total_minutes(legs: list[Leg]) -> float:
    return round(sum(leg.minutes for leg in legs), 3)


def scale_ride(legs: list[Leg], factor: float) -> list[Leg]:
    """Traffic slows the ride, not the walking, waiting or parking."""
    return [leg.model_copy(update={"minutes": round(leg.minutes * factor, 3)}) if leg.kind == "ride" else leg
            for leg in legs]
