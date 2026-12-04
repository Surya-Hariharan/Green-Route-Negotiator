"""Sign-in with Google or GitHub: the OAuth authorization-code flow with PKCE.

Nothing is stored between the steps. What has to survive the round trip travels in short-lived cookies
signed by this server.
"""

import base64
import hashlib
import logging
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from urllib.parse import urlencode

import jwt

from app.config import get_settings
from app.services.external import http

logger = logging.getLogger(__name__)

STATE_TTL_S = 600  # time to finish at the provider
HANDOFF_TTL_S = 120  # time for the web app to collect its token


@dataclass(frozen=True)
class Provider:
    authorize_url: str
    token_url: str
    scope: str


PROVIDERS = {
    "google": Provider("https://accounts.google.com/o/oauth2/v2/auth", "https://oauth2.googleapis.com/token",
                       "openid email profile"),
    "github": Provider("https://github.com/login/oauth/authorize", "https://github.com/login/oauth/access_token",
                       "read:user user:email"),
}


@dataclass(frozen=True)
class Identity:
    provider: str
    subject: str  # the provider's permanent id for the person
    email: str  # verified by the provider
    name: str


class SignInError(Exception):
    """`code` is one of a fixed set the web app has words for."""

    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def configured() -> list[str]:
    settings = get_settings()
    return [name for name in PROVIDERS if settings.oauth_credentials(name)]


def redirect_uri(provider: str) -> str:
    return f"{get_settings().public_web_url}/api/v1/auth/oauth/{provider}/callback"


def _sign(use: str, ttl_s: int, **claims) -> str:
    claims |= {"use": use, "exp": datetime.now(UTC) + timedelta(seconds=ttl_s)}
    return jwt.encode(claims, get_settings().jwt_secret, algorithm="HS256")


def _read(use: str, token: str | None) -> dict | None:
    try:
        claims = jwt.decode(token or "", get_settings().jwt_secret, algorithms=["HS256"])
    except jwt.InvalidTokenError:
        return None
    return claims if claims.get("use") == use else None


def begin(provider: str) -> tuple[str, str]:
    """Where to send the browser, and the cookie it must bring back."""
    credentials = get_settings().oauth_credentials(provider)
    if provider not in PROVIDERS or not credentials:
        raise SignInError("unavailable")
    state, verifier = secrets.token_urlsafe(24), secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    query = {
        "client_id": credentials[0], "redirect_uri": redirect_uri(provider), "response_type": "code",
        "scope": PROVIDERS[provider].scope, "state": state,
        "code_challenge": challenge, "code_challenge_method": "S256",
    }
    if provider == "google":
        query["prompt"] = "select_account"
    cookie = _sign("oauth-state", STATE_TTL_S, provider=provider, state=state, verifier=verifier)
    return f"{PROVIDERS[provider].authorize_url}?{urlencode(query)}", cookie


async def finish(provider: str, code: str, state: str, cookie: str | None) -> Identity:
    """Check the browser is the one that started, then ask the provider who signed in."""
    started = _read("oauth-state", cookie)
    credentials = get_settings().oauth_credentials(provider)
    if not credentials:
        raise SignInError("unavailable")
    if not started or started["provider"] != provider or not secrets.compare_digest(started["state"], state):
        raise SignInError("expired")
    try:
        response = await http().post(
            PROVIDERS[provider].token_url, headers={"Accept": "application/json"},
            data={"client_id": credentials[0], "client_secret": credentials[1], "code": code,
                  "redirect_uri": redirect_uri(provider), "grant_type": "authorization_code",
                  "code_verifier": started["verifier"]},
        )
        body = response.json()
        if "access_token" not in body:
            logger.warning("%s refused the code: %s %s", provider, response.status_code, body.get("error"))
            raise SignInError("failed")
        return await (_google if provider == "google" else _github)(body["access_token"])
    except SignInError:
        raise
    except Exception as exc:  # the exception text can contain the request and its secrets
        logger.warning("%s sign-in failed (%s)", provider, type(exc).__name__)
        raise SignInError("failed") from None


async def _get(url: str, access_token: str):
    response = await http().get(url, headers={"Authorization": f"Bearer {access_token}",
                                              "Accept": "application/json"})
    return response.raise_for_status().json()


def _identity(provider: str, subject: str, email: str | None, name: str | None) -> Identity:
    if not email:
        raise SignInError("unverified_email")
    email = email.strip().lower()
    return Identity(provider, subject, email, (name or "").strip()[:100] or email.split("@")[0][:100])


async def _google(access_token: str) -> Identity:
    person = await _get("https://openidconnect.googleapis.com/v1/userinfo", access_token)
    email = person.get("email") if person.get("email_verified") is True else None
    return _identity("google", str(person["sub"]), email, person.get("name"))


async def _github(access_token: str) -> Identity:
    person = await _get("https://api.github.com/user", access_token)
    emails = await _get("https://api.github.com/user/emails", access_token)
    email = next((e["email"] for e in emails if e.get("primary") and e.get("verified")), None)
    return _identity("github", str(person["id"]), email, person.get("name") or person.get("login"))


def handoff(user_id: str) -> str:
    """A cookie the web app trades for its token, so no token ever appears in a URL."""
    return _sign("oauth-handoff", HANDOFF_TTL_S, account=user_id)


def redeem(cookie: str | None) -> str | None:
    claims = _read("oauth-handoff", cookie)
    return claims["account"] if claims else None
