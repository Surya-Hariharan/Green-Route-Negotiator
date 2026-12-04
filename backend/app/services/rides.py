"""Ride sharing between real accounts: offering, finding, asking and answering.

Positions of strangers are rounded, and contact details are shared only once a driver has accepted.
"""

from datetime import datetime, timedelta

from app import schemas
from app.config import get_settings
from app.core import matching
from app.core.geo import km_between
from app.core.models import Point, RateCard, Trip
from app.db import reference, rides, users
from app.db.tables import AccountRow, RideRequestRow, utcnow
from app.errors import ConflictError, ValidationError

MAX_MATCHES = 5
_PUBLIC_DECIMALS = 3  # about 100 m
_PAST_GRACE = timedelta(minutes=5)

_NOTE = "Drivers are other users of this app. Contact details are shared only after a driver accepts you."
_DEMO_NOTE = "Demo mode: drivers marked as demo are invented and never answer."
_SIGN_IN_NOTE = "Sign in to ask for a seat."


def _rounded(lon: float, lat: float) -> Point:
    return round(lon, _PUBLIC_DECIMALS), round(lat, _PUBLIC_DECIMALS)


def _first_name(account: AccountRow) -> str:
    return account.name.split()[0]


def _contact(account: AccountRow, accepted: bool) -> schemas.Contact | None:
    return schemas.Contact(email=account.email, phone=account.phone) if accepted else None


def _fit(item: rides.Listed, origin: Point, destination: Point, departs_at: datetime) -> matching.Fit | None:
    offer = item.offer
    return matching.fit(origin, destination, departs_at, (offer.origin_lon, offer.origin_lat),
                        (offer.dest_lon, offer.dest_lat), None if offer.is_demo else offer.departs_at,
                        offer.window_min)


def has_shared_car(origin: Point, destination: Point, departs_at: datetime, user_id: str) -> bool:
    """A car with a free seat that covers the whole journey makes the shared car an option."""
    return any(
        item.offer.mode == "car" and (found := _fit(item, origin, destination, departs_at)) is not None
        and found.kind == "shared_ride"
        for item in rides.candidates(origin, departs_at, user_id)
    )


def _match(item: rides.Listed, found: matching.Fit, departs_at: datetime, route_km: float, card: RateCard,
           request: RideRequestRow | None) -> schemas.RideMatch:
    offer = item.offer
    shared_km = route_km * found.shared_share
    return schemas.RideMatch(
        offer_id=offer.id, driver_name=_first_name(item.driver), driver_mode=offer.mode,
        departs_at=departs_at if offer.is_demo else offer.departs_at, cooperation_type=found.kind,
        compatibility_score=found.score, origin_name=offer.origin_name, destination_name=offer.dest_name,
        pickup=_rounded(offer.origin_lon, offer.origin_lat), dropoff=_rounded(offer.dest_lon, offer.dest_lat),
        pickup_gap_m=round(found.pickup_km * 1000), remaining_distance_m=round(found.remaining_km * 1000),
        seats_left=offer.seats - item.seats_taken,
        estimated_user_cost_saving_inr=round(shared_km * card.share_fare_saving_inr_per_km),
        estimated_driver_cost_saving_inr=round(shared_km * card.share_driver_saving_inr_per_km),
        estimated_carbon_saved_g=round(shared_km * card.share_co2_saving_g_per_km),
        request=schemas.RequestState(id=request.id, status=request.status) if request else None,
        is_demo=offer.is_demo,
    )


def matches(trip: Trip) -> schemas.CooperationResponse:
    car = trip.raw_metrics.get("car")
    route_km = car.distance_km if car and car.distance_km else km_between(trip.origin, trip.destination)
    card = reference.rate_card(trip.rate_card_id)
    account = users.get_user(trip.user_id) is not None
    mine = {row.offer_id: row for row, _ in rides.requests_by(trip.user_id)} if account else {}
    found = [
        _match(item, fitted, trip.departs_at, route_km, card, mine.get(item.offer.id))
        for item in rides.candidates(trip.origin, trip.departs_at, trip.user_id)
        if (fitted := _fit(item, trip.origin, trip.destination, trip.departs_at))
    ]
    found.sort(key=lambda m: (-m.compatibility_score, m.offer_id))
    notes = [_NOTE, _DEMO_NOTE if any(m.is_demo for m in found) else "", "" if account else _SIGN_IN_NOTE]
    return schemas.CooperationResponse(
        candidates=found[:MAX_MATCHES], can_request=account, note=" ".join(filter(None, notes)))


# --- offering ----------------------------------------------------------------------------------

def _offer_view(item: rides.Listed, requests: list[tuple[RideRequestRow, AccountRow]]) -> schemas.OfferView:
    offer = item.offer
    return schemas.OfferView(
        id=offer.id, mode=offer.mode, origin_name=offer.origin_name, destination_name=offer.dest_name,
        departs_at=offer.departs_at, window_min=offer.window_min, seats=offer.seats,
        seats_left=offer.seats - item.seats_taken, status=offer.status,
        requests=[
            schemas.IncomingRequest(id=row.id, status=row.status, rider_name=_first_name(rider),
                                    created_at=row.created_at, contact=_contact(rider, row.status == "accepted"))
            for row, rider in requests
        ],
    )


def publish(body: schemas.RideOfferRequest, driver_id: str) -> schemas.OfferView:
    if body.departs_at < utcnow() - _PAST_GRACE:
        raise ValidationError("departs_at is in the past")
    if body.mode == "two_wheeler" and body.seats != 1:
        raise ValidationError("a two-wheeler can offer one seat")
    origin, destination = (body.origin_lon, body.origin_lat), (body.dest_lon, body.dest_lat)
    if km_between(origin, destination) < 0.2:
        raise ValidationError("the ride is too short to share")
    fields = body.model_dump()
    created = rides.create_offer(driver_id=driver_id, dest_name=fields.pop("destination_name"), **fields)
    return _offer_view(created, [])


def my_offers(driver_id: str) -> list[schemas.OfferView]:
    return [_offer_view(item, requests) for item, requests in rides.offers_by(driver_id)]


# --- asking and answering ----------------------------------------------------------------------

def ask(body: schemas.RideRequestCreate, trip: Trip) -> schemas.RequestState:
    """Only a ride that fits one of the rider's own trips can be asked for."""
    item = rides.offer(body.offer_id)
    if item.offer.driver_id == trip.user_id:
        raise ConflictError("You cannot join your own ride.")
    if item.offer.status != "open" or item.seats_taken >= item.offer.seats:
        raise ConflictError("This ride is no longer available.")
    if item.offer.is_demo and not get_settings().demo_mode:
        raise ConflictError("This ride is no longer available.")
    if not _fit(item, trip.origin, trip.destination, trip.departs_at):
        raise ConflictError("This ride does not fit your trip.")
    row = rides.request_seat(body.offer_id, trip.user_id, trip.trip_id)
    return schemas.RequestState(id=row.id, status=row.status)


def my_requests(rider_id: str) -> list[schemas.OutgoingRequest]:
    return [
        schemas.OutgoingRequest(
            id=row.id, status=row.status, trip_id=row.trip_id, driver_name=_first_name(item.driver),
            mode=item.offer.mode, origin_name=item.offer.origin_name, destination_name=item.offer.dest_name,
            departs_at=item.offer.departs_at, contact=_contact(item.driver, row.status == "accepted"),
        )
        for row, item in rides.requests_by(rider_id)
    ]
