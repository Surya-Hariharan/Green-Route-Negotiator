"""Cities, rate cards and stations."""

from datetime import date

from sqlalchemy import select

from app.config import get_settings
from app.core.geo import km_between
from app.core.models import City, ModeRate, Point, RateCard
from app.db.session import session
from app.db.tables import CityRow, ModeRateRow, RateCardRow, StationRow
from app.errors import ReferenceDataError


def _city(row: CityRow) -> City:
    return City(id=row.id, name=row.name, country_code=row.country_code, currency=row.currency,
                center=(row.center_lon, row.center_lat), radius_km=row.radius_km)


def cities() -> list[City]:
    with session() as s:
        return [_city(r) for r in s.scalars(select(CityRow).where(CityRow.is_active).order_by(CityRow.name))]


def default_city() -> City:
    wanted = get_settings().default_city
    if found := next((c for c in cities() if c.id == wanted), None):
        return found
    raise ReferenceDataError(f"default city {wanted!r} is not seeded; run `python -m app.manage setup`")


def city_for(point: Point) -> tuple[City, bool]:
    """The city covering a point, or the configured default with False when none does."""
    known = cities()
    inside = [(km_between(point, c.center), c) for c in known]
    if covering := [(gap, c) for gap, c in inside if gap <= c.radius_km]:
        return min(covering, key=lambda item: item[0])[1], True
    return default_city(), False


def _card(row: RateCardRow, modes: list[ModeRateRow]) -> RateCard:
    figures = {c.name: getattr(row, c.name) for c in RateCardRow.__table__.columns}
    return RateCard(**figures, modes={
        m.mode: ModeRate(co2_g_per_km=m.co2_g_per_km, cost_inr_per_km=m.cost_inr_per_km, park_min=m.park_min,
                         wait_min=m.wait_min, eco_score=m.eco_score)
        for m in modes
    })


def rate_card(card_id: int) -> RateCard:
    with session() as s:
        row = s.get(RateCardRow, card_id)
        if row is None:
            raise ReferenceDataError(f"rate card {card_id} does not exist")
        return _card(row, list(s.scalars(select(ModeRateRow).where(ModeRateRow.rate_card_id == card_id))))


def current_rate_card(city_id: str, on: date) -> RateCard:
    query = (select(RateCardRow.id).where(RateCardRow.city_id == city_id, RateCardRow.effective_from <= on)
             .order_by(RateCardRow.effective_from.desc()).limit(1))
    with session() as s:
        card_id = s.scalar(query)
    if card_id is None:
        raise ReferenceDataError(f"city {city_id!r} has no rate card in force; run `python -m app.manage seed`")
    return rate_card(card_id)


def stations() -> dict[str, list[Point]]:
    """Station positions by mode. Seeded demo stations only count while demo mode is on."""
    query = select(StationRow)
    if not get_settings().demo_mode:
        query = query.where(StationRow.is_demo.is_(False))
    found: dict[str, list[Point]] = {}
    with session() as s:
        for row in s.scalars(query.order_by(StationRow.id)):
            found.setdefault(row.mode, []).append((row.lon, row.lat))
    return found
