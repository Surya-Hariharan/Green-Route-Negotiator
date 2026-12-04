"""Ride offers and the requests made on them."""

import uuid
from datetime import datetime, timedelta
from typing import NamedTuple

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.matching import MAX_WINDOW_MIN
from app.core.models import Point
from app.db.session import session
from app.db.tables import AccountRow, OfferRow, RideRequestRow, utcnow
from app.errors import ConflictError, ForbiddenError, RideNotFoundError

_NEARBY_DEG = 0.03  # a coarse box, about 3 km, narrowed afterwards by real distance


class Listed(NamedTuple):
    offer: OfferRow
    driver: AccountRow
    seats_taken: int


def _taken(s: Session, offer_id: str) -> int:
    return s.scalar(select(func.count()).select_from(RideRequestRow).where(
        RideRequestRow.offer_id == offer_id, RideRequestRow.status == "accepted"))


def _listed(s: Session, offer: OfferRow) -> Listed:
    return Listed(offer, s.get(AccountRow, offer.driver_id), _taken(s, offer.id))


def create_offer(**fields) -> Listed:
    with session() as s:
        offer = OfferRow(id=str(uuid.uuid4()), **fields)
        s.add(offer)
        s.commit()
        return _listed(s, offer)


def offer(offer_id: str) -> Listed:
    with session() as s:
        row = s.get(OfferRow, offer_id)
        if row is None:
            raise RideNotFoundError("That ride offer does not exist.")
        return _listed(s, row)


def offers_by(driver_id: str) -> list[tuple[Listed, list[tuple[RideRequestRow, AccountRow]]]]:
    with session() as s:
        rows = s.scalars(select(OfferRow).where(OfferRow.driver_id == driver_id).order_by(OfferRow.departs_at.desc()))
        out = []
        for row in rows:
            requests = s.execute(
                select(RideRequestRow, AccountRow).join(AccountRow, AccountRow.user_id == RideRequestRow.rider_id)
                .where(RideRequestRow.offer_id == row.id).order_by(RideRequestRow.created_at))
            out.append((_listed(s, row), [tuple(r) for r in requests]))
        return out


def candidates(origin: Point, departs_at: datetime, exclude_driver: str) -> list[Listed]:
    """Open offers with a free seat starting roughly here around then. Demo offers count only in demo mode."""
    lon, lat = origin
    window = timedelta(minutes=MAX_WINDOW_MIN)
    timely = and_(OfferRow.is_demo.is_(False), OfferRow.departs_at.between(departs_at - window, departs_at + window))
    if get_settings().demo_mode:
        timely = or_(timely, OfferRow.is_demo.is_(True))
    query = select(OfferRow).where(
        OfferRow.status == "open", timely, OfferRow.driver_id != exclude_driver,
        OfferRow.origin_lon.between(lon - _NEARBY_DEG, lon + _NEARBY_DEG),
        OfferRow.origin_lat.between(lat - _NEARBY_DEG, lat + _NEARBY_DEG),
    )
    with session() as s:
        listed = [_listed(s, row) for row in s.scalars(query)]
    return [item for item in listed if item.seats_taken < item.offer.seats]


def cancel_offer(offer_id: str, driver_id: str) -> None:
    with session() as s:
        row = s.get(OfferRow, offer_id)
        if row is None:
            raise RideNotFoundError("That ride offer does not exist.")
        if row.driver_id != driver_id:
            raise ForbiddenError("This ride offer belongs to someone else.")
        row.status = "cancelled"
        for request in s.scalars(select(RideRequestRow).where(RideRequestRow.offer_id == offer_id)):
            if request.status in ("pending", "accepted"):
                request.status, request.decided_at = "cancelled", utcnow()
        s.commit()


def request_seat(offer_id: str, rider_id: str, trip_id: str) -> RideRequestRow:
    """One request per rider and offer; a cancelled one may be made again."""
    with session() as s:
        row = s.scalar(select(RideRequestRow).where(
            RideRequestRow.offer_id == offer_id, RideRequestRow.rider_id == rider_id))
        if row is None:
            row = RideRequestRow(id=str(uuid.uuid4()), offer_id=offer_id, rider_id=rider_id, trip_id=trip_id)
            s.add(row)
        elif row.status == "cancelled":
            row.status, row.trip_id, row.decided_at = "pending", trip_id, None
        else:
            raise ConflictError(f"You already asked for this ride; the request is {row.status}.")
        s.commit()
        return row


def requests_by(rider_id: str) -> list[tuple[RideRequestRow, Listed]]:
    with session() as s:
        rows = s.scalars(select(RideRequestRow).where(RideRequestRow.rider_id == rider_id)
                         .order_by(RideRequestRow.created_at.desc()))
        return [(row, _listed(s, s.get(OfferRow, row.offer_id))) for row in rows]


def decide(request_id: str, driver_id: str, accept: bool) -> None:
    with session() as s:
        request = s.get(RideRequestRow, request_id)
        if request is None:
            raise RideNotFoundError("That ride request does not exist.")
        # Locked on PostgreSQL, so two accepts cannot both take the last seat.
        offer_row = s.scalar(select(OfferRow).where(OfferRow.id == request.offer_id).with_for_update())
        if offer_row.driver_id != driver_id:
            raise ForbiddenError("Only the driver can answer this request.")
        if request.status != "pending":
            raise ConflictError(f"This request is already {request.status}.")
        if accept and _taken(s, offer_row.id) >= offer_row.seats:
            raise ConflictError("Every seat on this ride is already taken.")
        request.status, request.decided_at = ("accepted" if accept else "declined"), utcnow()
        s.commit()


def withdraw(request_id: str, rider_id: str) -> None:
    with session() as s:
        request = s.get(RideRequestRow, request_id)
        if request is None:
            raise RideNotFoundError("That ride request does not exist.")
        if request.rider_id != rider_id:
            raise ForbiddenError("This request belongs to someone else.")
        if request.status not in ("pending", "accepted"):
            raise ConflictError(f"This request is already {request.status}.")
        request.status, request.decided_at = "cancelled", utcnow()
        s.commit()
