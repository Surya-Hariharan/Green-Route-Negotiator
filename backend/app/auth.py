"""Bearer tokens. Every caller's identity, account or anonymous, comes from a token this server signed."""

import uuid
from datetime import UTC, datetime, timedelta

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer

from app import schemas
from app.config import get_settings
from app.core.models import Trip
from app.db import trips, users
from app.errors import ForbiddenError

_bearer = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login", auto_error=False)
ACCOUNT_PREFIX = "usr_"
ANONYMOUS_PREFIX = "anon_"
ANONYMOUS_TTL_S = 365 * 24 * 3600  # it is only a device's identity


def unauthorized(detail: str = "Could not validate credentials") -> HTTPException:
    return HTTPException(401, detail, headers={"WWW-Authenticate": "Bearer"})


def create_token(user_id: str, ttl_seconds: int | None = None) -> str:
    settings = get_settings()
    expires = datetime.now(UTC) + timedelta(seconds=ttl_seconds or settings.jwt_ttl_seconds)
    return jwt.encode({"sub": user_id, "exp": expires}, settings.jwt_secret, algorithm="HS256")


def new_anonymous() -> schemas.AnonymousToken:
    user_id = f"{ANONYMOUS_PREFIX}{uuid.uuid4().hex}"
    return schemas.AnonymousToken(access_token=create_token(user_id, ANONYMOUS_TTL_S), user_id=user_id)


def caller(token: str | None = Depends(_bearer)) -> str:
    """The caller's id: an existing account or an anonymous device."""
    if token is None:
        raise unauthorized("Not authenticated")
    try:
        user_id = jwt.decode(token, get_settings().jwt_secret, algorithms=["HS256"])["sub"]
    except (jwt.InvalidTokenError, KeyError):
        raise unauthorized() from None
    if user_id.startswith(ANONYMOUS_PREFIX) or users.get_user(user_id):
        return user_id
    raise unauthorized()


def current_user(user_id: str = Depends(caller)) -> schemas.User:
    if user := users.get_user(user_id):
        return user
    raise unauthorized("Sign in to use this")


def load_own_trip(trip_id: str, user_id: str) -> Trip:
    trip = trips.get(trip_id)
    if trip.user_id != user_id:
        raise ForbiddenError("This trip belongs to someone else.")
    return trip


def own_trip(trip_id: str, user_id: str = Depends(caller)) -> Trip:
    return load_own_trip(trip_id, user_id)
