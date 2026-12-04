"""Door-to-door options: every mode is a list of legs, so their times compare like for like."""

from app.core.models import Leg, RateCard, RouteMetrics


def segments(points: list, pattern: tuple[str, ...] = ("clear", "mild", "heavy")) -> list[dict]:
    """Illustrative traffic colouring; not live traffic data."""
    return [{"start_idx": i, "end_idx": i + 1, "level": pattern[i % len(pattern)]} for i in range(len(points) - 1)]


def walk(straight_km: float, card: RateCard) -> Leg:
    km = straight_km * card.walk_detour
    return Leg(kind="walk", minutes=round(km / card.walk_kmh * 60, 3), distance_km=round(km, 3))


def transit_legs(wait_min: float, walk_in: Leg, ride_min: float, ride_km: float, walk_out: Leg) -> list[Leg]:
    return [walk_in, Leg(kind="wait", minutes=wait_min),
            Leg(kind="ride", minutes=round(ride_min, 3), distance_km=ride_km), walk_out]


def door_to_door(route: RouteMetrics, card: RateCard) -> list[Leg]:
    """Transit routes arrive with legs; a road route is the ride plus parking."""
    if route.legs:
        return route.legs
    ride = Leg(kind="ride", minutes=route.duration_min, distance_km=route.distance_km)
    parking = card.modes[route.mode].park_min
    return [ride, Leg(kind="park", minutes=parking)] if parking else [ride]


def total_minutes(legs: list[Leg]) -> float:
    return round(sum(leg.minutes for leg in legs), 3)


def scale_ride(legs: list[Leg], factor: float) -> list[Leg]:
    """Traffic slows the ride, not the walking, waiting or parking."""
    return [leg.model_copy(update={"minutes": round(leg.minutes * factor, 3)}) if leg.kind == "ride" else leg
            for leg in legs]
