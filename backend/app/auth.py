"""Bearer tokens. A signed-in caller's identity always comes from the token."""

from datetime import UTC, datetime, timedelta

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer

from app import db, schemas
from app.config import get_settings
from app.errors import ForbiddenError

_bearer = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login", auto_error=False)
ACCOUNT_PREFIX = "usr_"


def unauthorized(detail: str = "Could not validate credentials") -> HTTPException:
    return HTTPException(401, detail, headers={"WWW-Authenticate": "Bearer"})


def create_token(user_id: str) -> str:
    settings = get_settings()
    expires = datetime.now(UTC) + timedelta(seconds=settings.jwt_ttl_seconds)
    return jwt.encode({"sub": user_id, "exp": expires}, settings.jwt_secret, algorithm="HS256")


def optional_user(token: str | None = Depends(_bearer)) -> schemas.User | None:
    if token is None:
        return None
    try:
        user_id = jwt.decode(token, get_settings().jwt_secret, algorithms=["HS256"])["sub"]
    except (jwt.InvalidTokenError, KeyError):
        raise unauthorized() from None
    user = db.get_user(user_id)
    if user is None:
        raise unauthorized()
    return user


def current_user(user: schemas.User | None = Depends(optional_user)) -> schemas.User:
    if user is None:
        raise unauthorized("Not authenticated")
    return user


def acting_user_id(claimed: str, user: schemas.User | None) -> str:
    """Anonymous callers may use their own device id, never an account id."""
    if user:
        return user.id
    if claimed.startswith(ACCOUNT_PREFIX):
        raise unauthorized("Sign in to act as this account")
    return claimed


def require_owner(owner_id: str, user: schemas.User | None) -> None:
    if owner_id.startswith(ACCOUNT_PREFIX) and (user is None or user.id != owner_id):
        raise ForbiddenError("This trip belongs to another account.")
