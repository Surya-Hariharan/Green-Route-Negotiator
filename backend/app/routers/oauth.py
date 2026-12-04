"""Social sign-in. The first two routes are visited by the browser itself, so they answer with redirects."""

from fastapi import APIRouter, Cookie, Depends, Response
from fastapi.responses import RedirectResponse

from app import schemas
from app.auth import create_token, unauthorized
from app.config import get_settings
from app.db import users
from app.services import limits, oauth

PATH = "/api/v1/auth/oauth"
STATE_COOKIE = "greenroute_oauth_state"
HANDOFF_COOKIE = "greenroute_oauth_handoff"

router = APIRouter(prefix=PATH, tags=["account"], dependencies=[Depends(limits.sign_in)])


def _set(response: Response, name: str, value: str, max_age: int) -> None:
    response.set_cookie(name, value, max_age=max_age, path=PATH, httponly=True, samesite="lax",
                        secure=get_settings().public_web_url.startswith("https://"))


def _to_web(query: str) -> RedirectResponse:
    response = RedirectResponse(f"{get_settings().public_web_url}/login?{query}", status_code=303)
    response.delete_cookie(STATE_COOKIE, path=PATH)
    return response


@router.post("/session", response_model=schemas.TokenResponse)
def collect(response: Response, handoff: str | None = Cookie(default=None, alias=HANDOFF_COOKIE)):
    """The web app trades the cookie left by the callback for its token."""
    user_id = oauth.redeem(handoff)
    user = users.get_user(user_id) if user_id else None
    if user is None:
        raise unauthorized("The sign-in expired. Try again.")
    response.delete_cookie(HANDOFF_COOKIE, path=PATH)
    return schemas.TokenResponse(access_token=create_token(user.id), user=user)


@router.get("/{provider}")
def start(provider: str):
    try:
        url, state = oauth.begin(provider)
    except oauth.SignInError as failure:
        return _to_web(f"social_error={failure.code}")
    response = RedirectResponse(url, status_code=303)
    _set(response, STATE_COOKIE, state, oauth.STATE_TTL_S)
    return response


@router.get("/{provider}/callback")
async def callback(provider: str, code: str = "", state: str = "", error: str = "",
                   started: str | None = Cookie(default=None, alias=STATE_COOKIE)):
    if error or not code:
        return _to_web("social_error=cancelled")
    try:
        identity = await oauth.finish(provider, code, state, started)
    except oauth.SignInError as failure:
        return _to_web(f"social_error={failure.code}")
    user_id = users.sign_in_external(identity.provider, identity.subject, identity.email, identity.name)
    if user_id is None:
        return _to_web("social_error=email_taken")
    response = _to_web("social=done")
    _set(response, HANDOFF_COOKIE, oauth.handoff(user_id), oauth.HANDOFF_TTL_S)
    return response
