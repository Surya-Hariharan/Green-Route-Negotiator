"""Loads the versioned data files in this folder into the database. Safe to run repeatedly."""

import json
from datetime import date
from functools import lru_cache
from pathlib import Path

from sqlalchemy import select

from app.db import users
from app.db.session import insert_if_absent, session
from app.db.tables import AccountRow, CityRow, ModeRateRow, OfferRow, RateCardRow, StationRow, utcnow

_FOLDER = Path(__file__).resolve().parent
_DEMO_WINDOW_MIN = 120


@lru_cache(maxsize=2)
def load(name: str) -> dict:
    return json.loads((_FOLDER / f"{name}.json").read_text(encoding="utf-8"))


def seed_reference() -> None:
    """Add missing cities and rate cards. An existing card is left alone: trips refer to it."""
    data = load("reference")
    with session() as s:
        for city in data["cities"]:
            override = city.get("rate_card", {})
            if s.get(CityRow, city["id"]) is None:
                s.add(CityRow(**{k: v for k, v in city.items() if k != "rate_card"}))
                s.flush()
            figures = {**data["rate_card_defaults"], **override}
            figures.pop("modes", None)
            effective = date.fromisoformat(figures.pop("effective_from"))
            if s.scalar(select(RateCardRow.id).where(
                    RateCardRow.city_id == city["id"], RateCardRow.effective_from == effective)):
                continue
            card = RateCardRow(city_id=city["id"], effective_from=effective, **figures)
            s.add(card)
            s.flush()
            modes = {**data["rate_card_defaults"]["modes"], **override.get("modes", {})}
            s.add_all(ModeRateRow(rate_card_id=card.id, mode=mode, **rate) for mode, rate in modes.items())
        s.commit()


def seed_demo() -> None:
    """Invented stations and drivers, all flagged so they disappear when demo mode is switched off."""
    data = load("demo")
    with session() as s:
        for city_id, by_mode in data["stations"].items():
            for mode, points in by_mode.items():
                for number, (lon, lat) in enumerate(points, 1):
                    insert_if_absent(s, StationRow, city_id=city_id, mode=mode, name=f"Demo {mode} stop {number}",
                                     lat=lat, lon=lon, is_demo=True)
        for driver in data["drivers"]:
            users.ensure_user(s, driver["id"], kind="demo")
            if s.get(AccountRow, driver["id"]) is None:
                s.add(AccountRow(user_id=driver["id"], email=f"{driver['id']}@demo.invalid",
                                 password_hash="!", name=driver["name"]))
                s.flush()
            offer_id = f"demo-{driver['id']}"
            if s.get(OfferRow, offer_id) is None:
                (origin_name, origin_lon, origin_lat), (dest_name, dest_lon, dest_lat) = (
                    driver["origin"], driver["destination"])
                s.add(OfferRow(
                    id=offer_id, driver_id=driver["id"], mode=driver["mode"], seats=driver["seats"],
                    origin_name=origin_name, origin_lon=origin_lon, origin_lat=origin_lat, dest_name=dest_name,
                    dest_lon=dest_lon, dest_lat=dest_lat, departs_at=utcnow(), window_min=_DEMO_WINDOW_MIN,
                    is_demo=True,
                ))
        s.commit()
