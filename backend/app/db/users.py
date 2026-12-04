"""Identities, accounts and learned preferences."""

import secrets
import uuid
from datetime import UTC, datetime, timedelta
from hashlib import pbkdf2_hmac

from sqlalchemy import delete, exists, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import schemas
from app.core.learning import learned_weights
from app.core.models import UserPreference
from app.db.session import insert_if_absent, session
from app.db.tables import AccountRow, LessonRow, OfferRow, PreferredModeRow, RideRequestRow, TripRow, UserRow, utcnow
from app.errors import ValidationError

DEFAULT_PREFERRED_MODES = ("car", "two_wheeler", "cycling")
_ALGORITHM = "pbkdf2_sha256"
_ITERATIONS = 600_000  # OWASP guidance for PBKDF2-SHA256


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = pbkdf2_hmac("sha256", password.encode(), salt.encode(), _ITERATIONS).hex()
    return f"{_ALGORITHM}${_ITERATIONS}${salt}${digest}"


def password_matches(password: str, stored: str) -> bool:
    try:
        algorithm, iterations, salt, digest = stored.split("$")
    except ValueError:
        return False  # seeded demo drivers carry no password
    if algorithm != _ALGORITHM:
        return False
    candidate = pbkdf2_hmac("sha256", password.encode(), salt.encode(), int(iterations)).hex()
    return secrets.compare_digest(candidate, digest)


# --- identity ----------------------------------------------------------------------------------

def ensure_user(s: Session, user_id: str, kind: str = "anonymous") -> None:
    """Anonymous devices get a row only once they own something."""
    insert_if_absent(s, UserRow, id=user_id, kind=kind, created_at=utcnow())


def _user(s: Session, account: AccountRow) -> schemas.User:
    modes = s.scalars(select(PreferredModeRow.mode).where(PreferredModeRow.user_id == account.user_id)
                      .order_by(PreferredModeRow.position))
    created = s.get(UserRow, account.user_id).created_at
    return schemas.User(
        id=account.user_id, email=account.email, phone=account.phone, name=account.name, location=account.location,
        personality_tag=account.personality_tag, preferred_modes=list(modes), avatar_url=account.avatar_url,
        created_at=created.isoformat().replace("+00:00", "Z"),
    )


def _by_identifier(s: Session, identifier: str) -> AccountRow | None:
    column = AccountRow.email if "@" in identifier else AccountRow.phone
    return s.scalar(select(AccountRow).where(column == identifier))


def _set_modes(s: Session, user_id: str, modes: list[str]) -> None:
    s.execute(delete(PreferredModeRow).where(PreferredModeRow.user_id == user_id))
    s.add_all(PreferredModeRow(user_id=user_id, mode=m, position=i) for i, m in enumerate(dict.fromkeys(modes)))


def create_user(body: schemas.SignUpRequest) -> schemas.User:
    identifier = body.identifier.strip().lower()
    taken = ValidationError("An account with this identifier already exists.")
    user_id = f"usr_{uuid.uuid4().hex}"
    with session() as s:
        if _by_identifier(s, identifier):
            raise taken
        s.add(UserRow(id=user_id, kind="account"))
        s.flush()
        account = AccountRow(
            user_id=user_id, email=identifier if "@" in identifier else None,
            phone=None if "@" in identifier else identifier, password_hash=hash_password(body.password),
            name=body.name.strip(), location=body.location.strip(), personality_tag=body.personality_tag.strip(),
        )
        s.add(account)
        try:
            s.flush()
        except IntegrityError:  # another request claimed the identifier between the check and the insert
            raise taken from None
        _set_modes(s, user_id, list(DEFAULT_PREFERRED_MODES))
        s.commit()
        return _user(s, account)


def authenticate(identifier: str, password: str) -> schemas.User | None:
    with session() as s:
        account = _by_identifier(s, identifier.strip().lower())
        if account and password_matches(password, account.password_hash):
            return _user(s, account)
    return None


def get_user(user_id: str) -> schemas.User | None:
    with session() as s:
        account = s.get(AccountRow, user_id)
        return _user(s, account) if account else None


def update_user(user_id: str, body: schemas.UpdateProfileRequest) -> schemas.User:
    changes = body.model_dump(exclude_none=True)
    modes = changes.pop("preferred_modes", None)
    if "avatar_base64" in changes:
        changes["avatar_url"] = changes.pop("avatar_base64")
    with session() as s:
        account = s.get(AccountRow, user_id)
        for key, value in changes.items():
            setattr(account, key, value)
        if modes is not None:
            _set_modes(s, user_id, modes)
        s.commit()
        return _user(s, account)


def delete_user(user_id: str) -> None:
    """Everything the user owns goes with them, through the foreign keys."""
    with session() as s:
        s.execute(delete(UserRow).where(UserRow.id == user_id))
        s.commit()


def purge_anonymous(idle_days: int) -> int:
    """Remove anonymous devices that have not planned a trip for a while, with their trips."""
    cutoff = datetime.now(UTC) - timedelta(days=idle_days)
    recent = exists().where(TripRow.user_id == UserRow.id, TripRow.updated_at >= cutoff)
    riding = exists().where(RideRequestRow.rider_id == UserRow.id)
    driving = exists().where(OfferRow.driver_id == UserRow.id)
    with session() as s:
        result = s.execute(delete(UserRow).where(
            UserRow.kind == "anonymous", UserRow.created_at < cutoff, ~recent, ~riding, ~driving))
        s.commit()
        return result.rowcount


# --- preference memory -------------------------------------------------------------------------

def get_preference(user_id: str) -> UserPreference:
    query = select(LessonRow).where(LessonRow.user_id == user_id).order_by(LessonRow.created_at, LessonRow.trip_id)
    with session() as s:
        lessons = [{"time": r.time, "cost": r.cost, "carbon": r.carbon} for r in s.scalars(query)]
    weights = learned_weights(lessons)
    return UserPreference(user_id=user_id, w_time=weights["time"], w_cost=weights["cost"],
                          w_carbon=weights["carbon"], trip_count=len(lessons))


def set_lesson(s: Session, trip_id: str, user_id: str, lesson: dict[str, float] | None) -> None:
    """Replace what this trip taught; None withdraws it."""
    row = s.get(LessonRow, trip_id)
    if lesson is None:
        if row:
            s.delete(row)
    elif row:
        row.time, row.cost, row.carbon = lesson["time"], lesson["cost"], lesson["carbon"]
    else:
        s.add(LessonRow(trip_id=trip_id, user_id=user_id, **lesson))
