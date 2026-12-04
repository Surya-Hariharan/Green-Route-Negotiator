"""Whether a driver's offer fits a traveller's trip. Pure rules; the thresholds are policy, not data."""

from datetime import datetime
from typing import NamedTuple

from app.core.geo import km_between
from app.core.models import Point

PICKUP_KM = 1.5  # furthest a driver's start may be from the traveller's
DROPOFF_KM = 1.5  # within this of the destination, the whole journey is shared
MAX_REMAINING_SHARE = 0.5  # a part-way ride must cover at least half of the journey
MAX_WINDOW_MIN = 120


class Fit(NamedTuple):
    kind: str  # shared_ride | shared_first_leg
    score: float  # 0..1, higher is better
    pickup_km: float
    remaining_km: float  # from the drop-off to the traveller's destination
    shared_share: float  # fraction of the journey travelled together


def fit(
    origin: Point, destination: Point, departs_at: datetime,
    offer_origin: Point, offer_destination: Point, offer_departs_at: datetime | None, window_min: int,
) -> Fit | None:
    """`offer_departs_at` is None for a repeating demo offer, which suits any time."""
    pickup = km_between(origin, offer_origin)
    apart = 0.0 if offer_departs_at is None else abs((departs_at - offer_departs_at).total_seconds()) / 60
    direct = km_between(origin, destination)
    if pickup > PICKUP_KM or apart > window_min or not direct:
        return None
    remaining = km_between(offer_destination, destination)
    if remaining <= DROPOFF_KM and remaining < direct:
        kind, shared = "shared_ride", 1.0
    elif remaining <= MAX_REMAINING_SHARE * direct:
        kind, shared = "shared_first_leg", 1.0 - remaining / direct
    else:
        return None
    score = 1.0 - 0.35 * pickup / PICKUP_KM - 0.35 * min(1.0, remaining / direct) - 0.3 * apart / window_min
    return Fit(kind, round(max(0.0, score), 2), pickup, remaining, shared)
