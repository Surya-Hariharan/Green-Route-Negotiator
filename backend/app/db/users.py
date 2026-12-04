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
from app.db.tables import (
    AccountRow,
    ExternalIdentityRow,
    LessonRow,
    OfferRow,
    PreferredModeRow,
    RideRequestRow,
    TripRow,
    UserRow,
    utcnow,
)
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
        return False  # demo drivers and social accounts carry no password
    if algorithm != _ALGORITHM:
        return False
    candidate = pbkdf2_hmac("sha256", password.encode(), salt.encode(), int(iterations)).hex()
    return secrets.compare_digest(candidate, digest)


# --- identity ----------------------------------------------------------------------------------

def ensure_user(s: Session, user_id: str, kind: str = "anonymous") -> None:
    """Anonymous devices get a row only once they own something."""
    insert_if_absent(s, UserRow, id=user_id, kind=kind, created_at=utcnow())


def _split_name(name: str) -> tuple[str, str]:
    parts = name.strip().split(None, 1)
    return (parts[0], parts[1]) if len(parts) == 2 else (parts[0] if parts else "", "")


def _user(s: Session, account: AccountRow) -> schemas.User:
    modes = s.scalars(select(PreferredModeRow.mode).where(PreferredModeRow.user_id == account.user_id)
                      .order_by(PreferredModeRow.position))
    created = s.get(UserRow, account.user_id).created_at
    fallback_first, fallback_last = _split_name(account.name)
    first_name = account.first_name or fallback_first
    last_name = account.last_name or fallback_last
    return schemas.User(
        id=account.user_id, email=account.email, phone=account.phone, name=account.name,
        first_name=first_name, last_name=last_name, phone_code=account.phone_code or "+91",
        location=account.location, personality_tag=account.personality_tag,
        preferred_modes=list(modes), avatar_url=account.avatar_url,
        created_at=created.isoformat().replace("+00:00", "Z"),
    )


def _by_identifier(s: Session, identifier: str) -> AccountRow | None:
    column = AccountRow.email if "@" in identifier else AccountRow.phone
    return s.scalar(select(AccountRow).where(column == identifier))


def _set_modes(s: Session, user_id: str, modes: list[str]) -> None:
    s.execute(delete(PreferredModeRow).where(PreferredModeRow.user_id == user_id))
    s.add_all(PreferredModeRow(user_id=user_id, mode=m, position=i) for i, m in enumerate(dict.fromkeys(modes)))


def _new_account(s: Session, identifier: str, **fields) -> AccountRow:
    """Raises IntegrityError if another request claimed the identifier first."""
    user_id = f"usr_{uuid.uuid4().hex}"
    s.add(UserRow(id=user_id, kind="account"))
    s.flush()
    column = "email" if "@" in identifier else "phone"
    account = AccountRow(user_id=user_id, **{column: identifier}, **fields)
    s.add(account)
    s.flush()
    _set_modes(s, user_id, list(DEFAULT_PREFERRED_MODES))
    return account


def create_user(body: schemas.SignUpRequest) -> schemas.User:
    identifier = body.identifier.strip().lower()
    first_name = body.first_name.strip()
    last_name = body.last_name.strip()
    full_name = f"{first_name} {last_name}".strip() or body.name.strip()
    if not full_name:
        raise ValidationError("Name is required.")
    if not first_name:
        first_name, last_name = _split_name(full_name)
    phone_code = body.phone_code.strip() or "+91"
    raw_phone = body.phone_number.strip()
    explicit_phone = f"{phone_code}{raw_phone}" if raw_phone and not raw_phone.startswith("+") else raw_phone
    taken = ValidationError("An account with this identifier already exists.")
    with session() as s:
        if _by_identifier(s, identifier):
            raise taken
        if explicit_phone and _by_identifier(s, explicit_phone):
            raise ValidationError("An account with this phone number already exists.")
        try:
            extra_phone = {"phone": explicit_phone} if ("@" in identifier and explicit_phone) else {}
            account = _new_account(
                s, identifier, password_hash=hash_password(body.password), name=full_name,
                first_name=first_name, last_name=last_name, phone_code=phone_code,
                location=body.location.strip(), personality_tag=body.personality_tag.strip(),
                **extra_phone,
            )
        except IntegrityError:
            raise taken from None
        s.commit()
        return _user(s, account)


def sign_in_external(provider: str, subject: str, email: str, name: str) -> str | None:
    """The account this identity opens, created on first use.

    None if the email already belongs to an account. It is never linked automatically: sign-up does not
    verify addresses, so whoever registered it may not be its owner and would keep their password.
    """
    with session() as s:
        if link := s.get(ExternalIdentityRow, (provider, subject)):
            return link.user_id
        if _by_identifier(s, email):
            return None
        try:
            account = _new_account(s, email, password_hash="", name=name)  # "" matches no password
            s.add(ExternalIdentityRow(provider=provider, subject=subject, user_id=account.user_id))
            s.commit()
        except IntegrityError:  # the same sign-in finished twice at once
            s.rollback()
            link = s.get(ExternalIdentityRow, (provider, subject))
            return link.user_id if link else None
        return account.user_id


def authenticate(identifier: str, password: str) -> schemas.User | None:
    with session() as s:
        account = _by_identifier(s, identifier.strip().lower())
        if account and "@" not in identifier and account.email:
            return None  # on an account with an email, the phone number is only an unverified contact detail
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
    if "phone" in changes:
        changes["phone"] = changes["phone"].strip() or None
    with session() as s:
        account = s.get(AccountRow, user_id)
        if "phone" in changes and not account.email and changes["phone"] != account.phone:
            raise ValidationError("You sign in with this phone number, so it cannot be changed or removed yet.")
        if "first_name" in changes or "last_name" in changes:
            first = (changes.get("first_name", account.first_name) or "").strip()
            last = (changes.get("last_name", account.last_name) or "").strip()
            changes["first_name"] = first
            changes["last_name"] = last
            combined = f"{first} {last}".strip()
            if combined and "name" not in changes:
                changes["name"] = combined
        elif "name" in changes:
            first, last = _split_name(changes["name"])
            changes["first_name"] = first
            changes["last_name"] = last
        for key, value in changes.items():
            setattr(account, key, value)
        try:
            s.flush()  # here, so a taken number is not first noticed by a later query's autoflush
        except IntegrityError:
            s.rollback()
            raise ValidationError("This phone number is already in use.") from None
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
