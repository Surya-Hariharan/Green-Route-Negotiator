"""The relational schema. Change it here, then add a migration under app/migrations/versions."""

from datetime import UTC, date, datetime

from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    MetaData,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.types import TypeDecorator

from app.core.models import TRACKED_MODES

USER_KINDS = ("account", "anonymous", "demo")
SIGN_IN_PROVIDERS = ("google", "github")
DRIVER_MODES = ("car", "two_wheeler")
STATION_MODES = ("bus", "metro")
SCENARIOS = ("baseline", "surge")
OFFER_STATUSES = ("open", "cancelled")
REQUEST_STATUSES = ("pending", "accepted", "declined", "cancelled")


def utcnow() -> datetime:
    return datetime.now(UTC)


class UtcDateTime(TypeDecorator):
    """Timezone-aware UTC on every backend; SQLite drops the zone, so it is put back on the way out."""

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            raise ValueError("naive datetimes are not accepted")
        return value.astimezone(UTC)

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


def one_of(column: str, values: tuple[str, ...]) -> CheckConstraint:
    listed = ", ".join(f"'{v}'" for v in values)
    return CheckConstraint(f"{column} IN ({listed})", name=f"{column}_known")


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention={
        "ix": "ix_%(table_name)s_%(column_0_N_name)s",
        "uq": "uq_%(table_name)s_%(column_0_N_name)s",
        "ck": "ck_%(table_name)s_%(constraint_name)s",
        "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
        "pk": "pk_%(table_name)s",
    })


# --- identity ----------------------------------------------------------------------------------

class UserRow(Base):
    """Anyone who owns data: an account, an anonymous device, or a seeded demo driver."""

    __tablename__ = "users"
    __table_args__ = (one_of("kind", USER_KINDS),)
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    kind: Mapped[str] = mapped_column(String(10))
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class AccountRow(Base):
    __tablename__ = "accounts"
    __table_args__ = (CheckConstraint("email IS NOT NULL OR phone IS NOT NULL", name="has_identifier"),)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    email: Mapped[str | None] = mapped_column(String(254), unique=True)
    phone: Mapped[str | None] = mapped_column(String(32), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    name: Mapped[str] = mapped_column(String(100))
    first_name: Mapped[str] = mapped_column(String(60), default="")
    last_name: Mapped[str] = mapped_column(String(60), default="")
    phone_code: Mapped[str] = mapped_column(String(8), default="+91")
    location: Mapped[str] = mapped_column(String(200), default="")
    personality_tag: Mapped[str] = mapped_column(String(100), default="")
    avatar_url: Mapped[str | None] = mapped_column(Text)
    updated_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow, onupdate=utcnow)


class ExternalIdentityRow(Base):
    """A Google or GitHub identity that signs in to an account."""

    __tablename__ = "external_identities"
    __table_args__ = (one_of("provider", SIGN_IN_PROVIDERS), UniqueConstraint("user_id", "provider"))
    provider: Mapped[str] = mapped_column(String(16), primary_key=True)
    subject: Mapped[str] = mapped_column(String(255), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("accounts.user_id", ondelete="CASCADE"))
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class PreferredModeRow(Base):
    __tablename__ = "account_preferred_modes"
    __table_args__ = (one_of("mode", TRACKED_MODES),)
    user_id: Mapped[str] = mapped_column(ForeignKey("accounts.user_id", ondelete="CASCADE"), primary_key=True)
    mode: Mapped[str] = mapped_column(String(16), primary_key=True)
    position: Mapped[int]


# --- reference data (seeded, see app/seeds) ----------------------------------------------------

class CityRow(Base):
    __tablename__ = "cities"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    country_code: Mapped[str] = mapped_column(String(2))
    currency: Mapped[str] = mapped_column(String(3))
    center_lat: Mapped[float]
    center_lon: Mapped[float]
    radius_km: Mapped[float]
    is_active: Mapped[bool] = mapped_column(default=True)


class RateCardRow(Base):
    """A city's figures from a given date. Never edited once trips refer to it: add a newer card instead."""

    __tablename__ = "rate_cards"
    __table_args__ = (UniqueConstraint("city_id", "effective_from"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    city_id: Mapped[str] = mapped_column(ForeignKey("cities.id", ondelete="CASCADE"))
    effective_from: Mapped[date]
    source: Mapped[str] = mapped_column(Text)
    fuel_price_inr_per_l: Mapped[float]
    fuel_co2_g_per_l: Mapped[float]
    walk_kmh: Mapped[float]
    walk_detour: Mapped[float]
    unknown_stop_walk_km: Mapped[float]
    cycling_kmh: Mapped[float]
    share_pickup_min: Mapped[float]
    share_fare_saving_inr_per_km: Mapped[float]
    share_co2_saving_g_per_km: Mapped[float]
    share_driver_saving_inr_per_km: Mapped[float]


class ModeRateRow(Base):
    __tablename__ = "mode_rates"
    __table_args__ = (one_of("mode", TRACKED_MODES), CheckConstraint("co2_g_per_km >= 0", name="co2_not_negative"))
    rate_card_id: Mapped[int] = mapped_column(ForeignKey("rate_cards.id", ondelete="CASCADE"), primary_key=True)
    mode: Mapped[str] = mapped_column(String(16), primary_key=True)
    co2_g_per_km: Mapped[float]
    cost_inr_per_km: Mapped[float | None]  # empty: derived from the fuel price
    park_min: Mapped[float] = mapped_column(default=0.0)
    wait_min: Mapped[float] = mapped_column(default=0.0)
    eco_score: Mapped[float]


class StationRow(Base):
    __tablename__ = "transit_stations"
    __table_args__ = (one_of("mode", STATION_MODES), UniqueConstraint("city_id", "mode", "name"))
    id: Mapped[int] = mapped_column(primary_key=True)
    city_id: Mapped[str] = mapped_column(ForeignKey("cities.id", ondelete="CASCADE"))
    mode: Mapped[str] = mapped_column(String(16))
    name: Mapped[str] = mapped_column(String(120))
    lat: Mapped[float]
    lon: Mapped[float]
    is_demo: Mapped[bool] = mapped_column(default=False)


# --- trips -------------------------------------------------------------------------------------

class TripRow(Base):
    __tablename__ = "trips"
    __table_args__ = (one_of("current_mode", TRACKED_MODES), Index(None, "user_id", "created_at"))
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    city_id: Mapped[str] = mapped_column(ForeignKey("cities.id"))
    rate_card_id: Mapped[int] = mapped_column(ForeignKey("rate_cards.id"))
    origin_lon: Mapped[float]
    origin_lat: Mapped[float]
    dest_lon: Mapped[float]
    dest_lat: Mapped[float]
    departs_at: Mapped[datetime] = mapped_column(UtcDateTime)
    current_mode: Mapped[str] = mapped_column(String(16))
    w_time: Mapped[float]
    w_cost: Mapped[float]
    w_carbon: Mapped[float]
    aqi: Mapped[float | None]
    weather: Mapped[dict | None] = mapped_column(JSON(none_as_null=True))
    adjustments: Mapped[dict] = mapped_column(JSON)
    shared_ride: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow, onupdate=utcnow)


class TripModeRow(Base):
    """One mode's routed figures, before any agent adjustment."""

    __tablename__ = "trip_modes"
    __table_args__ = (one_of("mode", TRACKED_MODES),)
    trip_id: Mapped[str] = mapped_column(ForeignKey("trips.id", ondelete="CASCADE"), primary_key=True)
    mode: Mapped[str] = mapped_column(String(16), primary_key=True)
    position: Mapped[int]
    available: Mapped[bool]
    distance_km: Mapped[float | None]
    duration_min: Mapped[float | None]
    cost_inr: Mapped[float | None]
    carbon_g: Mapped[float | None]
    routing_source: Mapped[str] = mapped_column(String(40))
    details: Mapped[dict] = mapped_column(JSON)  # legs, geometry, stops, traffic colouring, disclosure


class EvaluationRow(Base):
    """The immutable record of a verdict and the figures behind it."""

    __tablename__ = "trip_evaluations"
    __table_args__ = (one_of("scenario", SCENARIOS),)
    trip_id: Mapped[str] = mapped_column(ForeignKey("trips.id", ondelete="CASCADE"), primary_key=True)
    scenario: Mapped[str] = mapped_column(String(10), primary_key=True)
    decision: Mapped[str] = mapped_column(String(10))
    recommended_mode: Mapped[str] = mapped_column(String(16))
    snapshot: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class SelectionRow(Base):
    """What the traveller chose, with the figures in force at that moment."""

    __tablename__ = "trip_selections"
    __table_args__ = (one_of("selected_mode", TRACKED_MODES),)
    trip_id: Mapped[str] = mapped_column(ForeignKey("trips.id", ondelete="CASCADE"), primary_key=True)
    selected_mode: Mapped[str] = mapped_column(String(16))
    recommended_mode: Mapped[str] = mapped_column(String(16))
    distance_km: Mapped[float]
    duration_min: Mapped[float]
    cost_inr: Mapped[float]
    carbon_g: Mapped[float]
    carbon_saved_vs_car_g: Mapped[float]
    cost_saved_vs_car_inr: Mapped[float]
    eco_score: Mapped[float]
    origin_name: Mapped[str | None] = mapped_column(String(300))
    destination_name: Mapped[str | None] = mapped_column(String(300))
    route_geometry: Mapped[dict | None] = mapped_column(JSON(none_as_null=True))
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow, index=True)


class LessonRow(Base):
    """What one trip taught; at most one per trip. Preference weights are replayed from these."""

    __tablename__ = "preference_lessons"
    trip_id: Mapped[str] = mapped_column(ForeignKey("trips.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    time: Mapped[float]
    cost: Mapped[float]
    carbon: Mapped[float]
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


# --- ride sharing ------------------------------------------------------------------------------

class OfferRow(Base):
    __tablename__ = "ride_offers"
    __table_args__ = (
        one_of("mode", DRIVER_MODES), one_of("status", OFFER_STATUSES),
        CheckConstraint("seats BETWEEN 1 AND 6", name="seats_in_range"),
        Index(None, "status", "departs_at"),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    driver_id: Mapped[str] = mapped_column(ForeignKey("accounts.user_id", ondelete="CASCADE"), index=True)
    mode: Mapped[str] = mapped_column(String(16))
    origin_lon: Mapped[float]
    origin_lat: Mapped[float]
    origin_name: Mapped[str] = mapped_column(String(300))
    dest_lon: Mapped[float]
    dest_lat: Mapped[float]
    dest_name: Mapped[str] = mapped_column(String(300))
    departs_at: Mapped[datetime] = mapped_column(UtcDateTime)
    window_min: Mapped[int]
    seats: Mapped[int]
    status: Mapped[str] = mapped_column(String(10), default="open")
    is_demo: Mapped[bool] = mapped_column(default=False)  # a demo offer repeats: it matches any departure time
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class RideRequestRow(Base):
    __tablename__ = "ride_requests"
    __table_args__ = (one_of("status", REQUEST_STATUSES), UniqueConstraint("offer_id", "rider_id"))
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    offer_id: Mapped[str] = mapped_column(ForeignKey("ride_offers.id", ondelete="CASCADE"), index=True)
    rider_id: Mapped[str] = mapped_column(ForeignKey("accounts.user_id", ondelete="CASCADE"), index=True)
    trip_id: Mapped[str | None] = mapped_column(ForeignKey("trips.id", ondelete="SET NULL"), index=True)
    status: Mapped[str] = mapped_column(String(10), default="pending")
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    decided_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
