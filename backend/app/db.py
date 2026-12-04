"""SQLite persistence: trips, learned preference weights, users, and trip history."""

import json
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from functools import lru_cache
from hashlib import pbkdf2_hmac

from sqlalchemy import DateTime, create_engine, event, func, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker

from app import schemas
from app.config import get_settings
from app.core.learning import learned_weights
from app.core.models import Trip, UserPreference
from app.errors import TripNotFoundError, ValidationError

DEFAULT_MODES = ["car", "two_wheeler", "cycling"]


class Base(DeclarativeBase):
    pass


class UserRow(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(primary_key=True)
    email: Mapped[str | None] = mapped_column(unique=True)
    phone: Mapped[str | None] = mapped_column(unique=True)
    password_hash: Mapped[str]
    salt: Mapped[str]
    name: Mapped[str]
    location: Mapped[str]
    personality_tag: Mapped[str]
    preferred_modes: Mapped[str]
    avatar_url: Mapped[str | None]
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.current_timestamp())


class LessonRow(Base):
    """What one trip taught; at most one per trip. Weights are replayed from these."""

    __tablename__ = "preference_lessons"
    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    trip_id: Mapped[str] = mapped_column(unique=True)
    user_id: Mapped[str] = mapped_column(index=True)
    time: Mapped[float]
    cost: Mapped[float]
    carbon: Mapped[float]


class TripRow(Base):
    __tablename__ = "trips"
    trip_id: Mapped[str] = mapped_column(primary_key=True)
    data: Mapped[str]


class HistoryRow(Base):
    __tablename__ = "trip_history"
    trip_id: Mapped[str] = mapped_column(primary_key=True)
    user_id: Mapped[str] = mapped_column(index=True)
    selected_mode: Mapped[str]
    distance_km: Mapped[float]
    carbon_g: Mapped[float]
    cost_inr: Mapped[float]
    carbon_saved_vs_car_g: Mapped[float]
    cost_saved_vs_car_inr: Mapped[float]
    cooperation_used: Mapped[bool]
    origin_name: Mapped[str | None]
    destination_name: Mapped[str | None]
    duration_min: Mapped[float | None]
    route_geometry: Mapped[str | None]
    eco_score: Mapped[float]
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.current_timestamp())


@lru_cache(maxsize=1)
def _sessions() -> sessionmaker:
    engine = create_engine(f"sqlite:///{get_settings().db_path}", connect_args={"check_same_thread": False})
    event.listen(engine, "connect", lambda conn, _: conn.execute("PRAGMA journal_mode=WAL"))
    Base.metadata.create_all(engine)
    return sessionmaker(engine, expire_on_commit=False)


def init_db() -> None:
    _sessions()


def session() -> Session:
    return _sessions()()


def _utc_iso(value: datetime | None) -> str | None:
    return value.isoformat() + "Z" if value else None


# --- trips -------------------------------------------------------------------------------------

def save_trip(trip: Trip) -> None:
    with session() as s:
        s.merge(TripRow(trip_id=trip.trip_id, data=trip.model_dump_json()))
        s.commit()


def get_trip(trip_id: str) -> Trip:
    with session() as s:
        row = s.get(TripRow, trip_id)
    if row is None:
        raise TripNotFoundError(f"unknown trip_id {trip_id!r}")
    return Trip.model_validate_json(row.data)


# --- preference memory -------------------------------------------------------------------------

def get_preference(user_id: str) -> UserPreference:
    with session() as s:
        rows = s.scalars(select(LessonRow).where(LessonRow.user_id == user_id).order_by(LessonRow.id))
        lessons = [{"time": r.time, "cost": r.cost, "carbon": r.carbon} for r in rows]
    weights = learned_weights(lessons)
    return UserPreference(user_id=user_id, w_time=weights["time"], w_cost=weights["cost"],
                          w_carbon=weights["carbon"], trip_count=len(lessons))


def set_lesson(trip_id: str, user_id: str, lesson: dict[str, float] | None) -> UserPreference:
    """Replace what this trip taught; None withdraws it."""
    with session() as s:
        row = s.scalar(select(LessonRow).where(LessonRow.trip_id == trip_id))
        if lesson is None:
            if row:
                s.delete(row)
        elif row:
            row.time, row.cost, row.carbon = lesson["time"], lesson["cost"], lesson["carbon"]
        else:
            s.add(LessonRow(trip_id=trip_id, user_id=user_id, **lesson))
        s.commit()
    return get_preference(user_id)


# --- users -------------------------------------------------------------------------------------

def _hash(password: str, salt: str) -> str:
    return pbkdf2_hmac("sha256", password.encode(), salt.encode(), 100_000).hex()


def _user(row: UserRow) -> schemas.User:
    return schemas.User(
        id=row.id, email=row.email, phone=row.phone, name=row.name, location=row.location,
        personality_tag=row.personality_tag, preferred_modes=json.loads(row.preferred_modes),
        avatar_url=row.avatar_url, created_at=_utc_iso(row.created_at),
    )


def _by_identifier(s: Session, identifier: str) -> UserRow | None:
    column = UserRow.email if "@" in identifier else UserRow.phone
    return s.scalar(select(UserRow).where(column == identifier))


def create_user(body: schemas.SignUpRequest) -> schemas.User:
    identifier = body.identifier.strip().lower()
    salt = secrets.token_hex(16)
    with session() as s:
        if _by_identifier(s, identifier):
            raise ValidationError("An account with this identifier already exists.")
        row = UserRow(
            id=f"usr_{uuid.uuid4().hex[:12]}",
            email=identifier if "@" in identifier else None,
            phone=None if "@" in identifier else identifier,
            password_hash=_hash(body.password, salt), salt=salt, name=body.name.strip(),
            location=body.location.strip(), personality_tag=body.personality_tag.strip(),
            preferred_modes=json.dumps(DEFAULT_MODES),
        )
        s.add(row)
        s.commit()
        s.refresh(row)
        return _user(row)


def authenticate(identifier: str, password: str) -> schemas.User | None:
    with session() as s:
        row = _by_identifier(s, identifier.strip().lower())
        if row and secrets.compare_digest(row.password_hash, _hash(password, row.salt)):
            return _user(row)
    return None


def get_user(user_id: str) -> schemas.User | None:
    with session() as s:
        row = s.get(UserRow, user_id)
        return _user(row) if row else None


def update_user(user_id: str, body: schemas.UpdateProfileRequest) -> schemas.User:
    changes = body.model_dump(exclude_none=True)
    if "avatar_base64" in changes:
        changes["avatar_url"] = changes.pop("avatar_base64")
    if "preferred_modes" in changes:
        changes["preferred_modes"] = json.dumps(changes["preferred_modes"])
    with session() as s:
        row = s.get(UserRow, user_id)
        for key, value in changes.items():
            setattr(row, key, value)
        s.commit()
        return _user(row)


# --- history and impact ------------------------------------------------------------------------

def record_journey(**fields) -> None:
    with session() as s:
        s.merge(HistoryRow(**fields))
        s.commit()


def _history(user_id: str, limit: int | None = None) -> list[HistoryRow]:
    query = select(HistoryRow).where(HistoryRow.user_id == user_id).order_by(HistoryRow.created_at.desc())
    with session() as s:
        return list(s.scalars(query.limit(limit)))


def get_history(user_id: str, limit: int = 20) -> list[schemas.Journey]:
    out = []
    for row in _history(user_id, limit):
        data = {c.name: getattr(row, c.name) for c in HistoryRow.__table__.columns if c.name != "user_id"}
        geometry = json.loads(row.route_geometry) if row.route_geometry else {}
        data.update(route_geometry=geometry.get("coordinates", []), created_at=_utc_iso(row.created_at))
        out.append(schemas.Journey(**data))
    return out


def get_impact(user_id: str) -> schemas.ImpactStats:
    rows = _history(user_id)
    if not rows:
        return schemas.ImpactStats()
    carbon_saved = sum(r.carbon_saved_vs_car_g for r in rows)
    today = datetime.now(UTC).date()
    trajectory = []
    for day in (today - timedelta(days=n) for n in range(6, -1, -1)):
        todays = [r for r in rows if r.created_at.date() == day]
        actual = sum(r.carbon_g for r in todays) / 1000
        saved = sum(r.carbon_saved_vs_car_g for r in todays) / 1000
        trajectory.append(schemas.DailyEmission(
            day=day.strftime("%a"), actual_carbon_kg=round(actual, 2),
            baseline_carbon_kg=round(actual + saved, 2), saved_kg=round(saved, 2),
        ))
    return schemas.ImpactStats(
        total_trips=len(rows),
        green_choices=sum(r.selected_mode != "car" or r.cooperation_used for r in rows),
        carbon_saved_g=round(carbon_saved, 1),
        cost_saved_inr=round(sum(r.cost_saved_vs_car_inr for r in rows), 1),
        vehicle_trips_prevented=sum(r.cooperation_used for r in rows),
        trees_equivalent=int(carbon_saved / 21000),
        recent_trajectory=trajectory,
    )
