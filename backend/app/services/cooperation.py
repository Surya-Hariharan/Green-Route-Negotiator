"""Carpool and relay matching against a simulated Coimbatore commuter pool."""

from typing import NamedTuple

from app.core.adjust import CARPOOL_G_PER_KM, CARPOOL_INR_PER_KM
from app.core.models import Point, Trip
from app.schemas import CooperationCandidate, CooperationResponse
from app.services import llm
from app.services.routing import km_between

MIN_COMPATIBILITY = 0.2
DEFAULT_DEPARTURE_HOUR = 8.5
_CLOSE_KM = 1.5
_RELAY_WALK_KM = 0.6
_COMMUTER_SAVING_INR_PER_KM = 2.0
_WALK_M_PER_MIN = 80


class Commuter(NamedTuple):
    id: str
    name: str
    origin: Point
    destination: Point
    departure_hour: float
    window_min: float
    mode: str
    max_detour_min: float


# Named points around Coimbatore.
_GANDHIPURAM, _TOWN_HALL, _UKKADAM = (76.9558, 11.0168), (76.962, 11.0005), (76.959, 10.9925)
_PEELAMEDU, _SINGANALLUR, _RS_PURAM = (76.9725, 11.0183), (77.005, 11.002), (76.950, 11.005)
_JUNCTION, _RACE_COURSE = (76.9605, 10.9955), (76.9735, 11.007)

COMMUTERS = [
    Commuter("c_1", "Priya S.", _GANDHIPURAM, _PEELAMEDU, 8.5, 30, "car", 8),
    Commuter("c_2", "Raj K.", _RS_PURAM, _TOWN_HALL, 8.75, 15, "two_wheeler", 5),
    Commuter("c_3", "Anita M.", _SINGANALLUR, _JUNCTION, 9.0, 45, "car", 10),
    Commuter("c_4", "Vikram D.", _GANDHIPURAM, (76.990, 11.045), 8.25, 20, "two_wheeler", 6),
    Commuter("c_5", "Meera T.", _PEELAMEDU, _SINGANALLUR, 17.5, 30, "car", 12),
    Commuter("c_6", "Karthik R.", _RACE_COURSE, _UKKADAM, 16.0, 60, "two_wheeler", 5),
    Commuter("c_7", "Lakshmi V.", _JUNCTION, (76.985, 11.020), 18.0, 30, "car", 8),
    Commuter("c_8", "Surya P.", _TOWN_HALL, _GANDHIPURAM, 9.5, 20, "two_wheeler", 5),
    Commuter("c_9", "Divya S.", _RS_PURAM, _RACE_COURSE, 8.5, 30, "car", 7),
    Commuter("c_10", "Arun N.", (76.962, 11.010), _JUNCTION, 8.75, 20, "two_wheeler", 4),
    Commuter("c_11", "Bala G.", (76.956, 11.024), _GANDHIPURAM, 17.0, 45, "cycling", 10),
    Commuter("c_12", "Swathi K.", _SINGANALLUR, _PEELAMEDU, 8.0, 30, "car", 9),
]
HUBS = {
    "Gandhipuram Bus Stand": _GANDHIPURAM, "Ukkadam Bus Stand": _UKKADAM,
    "Coimbatore Junction Railway": (76.968, 10.996), "Singanallur Bus Stop": (77.014, 11.003),
    "Town Hall Bus Stop": _TOWN_HALL,
}


def compatibility(origin: Point, destination: Point, hour: float, c: Commuter) -> float:
    origin_gap, destination_gap = km_between(origin, c.origin), km_between(destination, c.destination)
    overlap = max(0.0, 1.0 - (origin_gap + destination_gap) / 10.0)
    direct = km_between(origin, destination)
    detour = min(1.0, (origin_gap + km_between(c.destination, destination)) / direct) if direct else 1.0
    late = max(0.0, abs(hour - c.departure_hour) - c.window_min / 60)
    # +0.2 is the constant carbon (0.1) and cost (0.1) benefit of sharing at all.
    return 0.35 * overlap - 0.2 * detour - 0.25 * min(1.0, late / 2) + 0.2


def match_type(origin: Point, destination: Point, c: Commuter) -> tuple[str, str | None, float | None] | None:
    """(kind, relay hub label, km from the hub to the traveller's destination) or None."""
    hub, hub_km = min(((name, km_between(c.destination, at)) for name, at in HUBS.items()), key=lambda h: h[1])
    if km_between(origin, c.origin) <= _CLOSE_KM:
        shared = km_between(destination, c.destination) <= _CLOSE_KM
        return ("shared_ride" if shared else "shared_first_leg", None, None)
    return ("relay", hub, km_between(HUBS[hub], destination)) if hub_km <= _CLOSE_KM else None


def has_match(origin: Point, destination: Point, hour: float = DEFAULT_DEPARTURE_HOUR) -> bool:
    return any(compatibility(origin, destination, hour, c) >= MIN_COMPATIBILITY
               and match_type(origin, destination, c) for c in COMMUTERS)


def _candidate(trip: Trip, c: Commuter, score: float, kind: str, hub: str | None, hub_km: float | None,
               route_km: float) -> CooperationCandidate:
    last_mile = None if hub is None else ("walk" if hub_km <= _RELAY_WALK_KM else "auto")
    split = kind == "shared_first_leg"
    return CooperationCandidate(
        commuter_id=c.id, commuter_name=c.name, commuter_mode=c.mode,
        commuter_origin=c.origin, commuter_destination=c.destination,
        compatibility_score=round(score, 2), cooperation_type=kind,
        meeting_point=trip.origin, meeting_point_label="Origin area",
        split_point=trip.destination if split else None, split_point_label="Along the route" if split else None,
        relay_hub=HUBS.get(hub), relay_hub_label=hub, relay_last_mile_mode=last_mile,
        relay_last_mile_distance_m=None if hub_km is None else int(hub_km * 1000),
        relay_last_mile_time_min=None if hub_km is None else round(hub_km * 1000 / _WALK_M_PER_MIN),
        estimated_detour_min=c.max_detour_min * 0.5,
        estimated_walk_m=hub_km * 1000 if last_mile == "walk" else 0,
        estimated_user_cost_saving_inr=round(route_km * CARPOOL_INR_PER_KM),
        estimated_commuter_cost_saving_inr=round(route_km * _COMMUTER_SAVING_INR_PER_KM),
        estimated_carbon_saved_g=round(route_km * CARPOOL_G_PER_KM),
        vehicle_trips_prevented=1, cooperation_narrative=f"Match found with {c.name} via {kind}.",
    )


async def find_cooperation(trip: Trip, departure_hour: float) -> CooperationResponse:
    car = trip.raw_metrics.get("car")
    route_km = car.distance_km if car and car.distance_km else km_between(trip.origin, trip.destination)
    found = []
    for c in COMMUTERS:
        score = compatibility(trip.origin, trip.destination, departure_hour, c)
        if score >= MIN_COMPATIBILITY and (match := match_type(trip.origin, trip.destination, c)):
            found.append(_candidate(trip, c, score, *match, route_km))
    top = sorted(found, key=lambda x: x.compatibility_score, reverse=True)[:3]
    deal = await llm.mediate(top[0], departure_hour) if top else None
    return CooperationResponse(candidates=top, negotiation=deal)
