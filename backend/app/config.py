"""The only place environment variables are read."""

import logging
import os
import secrets
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
DEFAULT_CORS = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174"


@dataclass(frozen=True)
class Settings:
    environment: str
    log_level: str
    cors_allow_origins: list[str]
    database_url: str
    database_pool_size: int
    auto_migrate: bool
    demo_mode: bool
    default_city: str
    geocoder_user_agent: str
    jwt_secret: str
    jwt_ttl_seconds: int
    public_web_url: str
    google_oauth_client_id: str | None
    google_oauth_client_secret: str | None
    github_oauth_client_id: str | None
    github_oauth_client_secret: str | None
    rate_limit_auth_per_min: int
    rate_limit_provider_per_min: int
    google_maps_api_key: str | None
    weatherstack_api_key: str | None
    groq_api_key: str | None
    groq_model_explanation: str
    groq_model_negotiation: str
    groq_model_intent: str
    elevenlabs_api_key: str | None
    elevenlabs_voice_id: str
    elevenlabs_model: str
    elevenlabs_stt_model: str
    elevenlabs_timeout_s: float

    @property
    def production(self) -> bool:
        return self.environment == "production"

    def oauth_credentials(self, provider: str) -> tuple[str, str] | None:
        """A provider's client id and secret, only when both are set."""
        pair = {
            "google": (self.google_oauth_client_id, self.google_oauth_client_secret),
            "github": (self.github_oauth_client_id, self.github_oauth_client_secret),
        }.get(provider)
        return pair if pair and all(pair) else None

    def problems(self) -> list[str]:
        """What makes this configuration unfit for production."""
        if not self.production:
            return []
        social = self.oauth_credentials("google") or self.oauth_credentials("github")
        local = self.public_web_url.startswith(("http://localhost", "http://127.0.0.1"))
        checks = (
            (len(os.getenv("JWT_SECRET", "")) < 32, "JWT_SECRET must be set to 32 or more characters"),
            (not self.database_url.startswith("postgresql"), "DATABASE_URL must point to PostgreSQL"),
            (self.demo_mode, "DEMO_MODE must be off"),
            (not self.google_maps_api_key, "GOOGLE_MAPS_API_KEY is required for routing"),
            ("*" in self.cors_allow_origins, "CORS_ALLOW_ORIGINS must not contain *"),
            (bool(social) and not (local or self.public_web_url.startswith("https://")),
             "PUBLIC_WEB_URL must use https for social sign-in"),
        )
        return [message for failed, message in checks if failed]


def _env(name: str, default: str = "") -> str:
    return os.getenv(name) or default


def _flag(name: str, default: bool) -> bool:
    raw = _env(name).strip().lower()
    return default if not raw else raw in ("1", "true", "yes", "on")


def _database_url() -> str:
    """Hosted providers hand out postgres:// URLs; SQLAlchemy needs the driver named."""
    url = _env("DATABASE_URL") or f"sqlite:///{(BACKEND_DIR / 'greenroute.db').as_posix()}"
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    load_dotenv(BACKEND_DIR / ".env")
    environment = _env("GREENROUTE_ENV", "development").strip().lower()
    secret = _env("JWT_SECRET")
    if len(secret) < 32:
        logging.getLogger(__name__).warning(
            "JWT_SECRET is unset or shorter than 32 characters; using a random key, so logins end on restart"
        )
        secret = secrets.token_hex(32)
    model = "openai/gpt-oss-20b"  # must support forced tool calling
    return Settings(
        environment=environment,
        log_level=_env("LOG_LEVEL", "INFO"),
        cors_allow_origins=[o.strip() for o in _env("CORS_ALLOW_ORIGINS", DEFAULT_CORS).split(",") if o.strip()],
        database_url=_database_url(),
        database_pool_size=int(_env("DATABASE_POOL_SIZE", "5")),
        auto_migrate=_flag("AUTO_MIGRATE", environment != "production"),
        demo_mode=_flag("DEMO_MODE", False),
        default_city=_env("DEFAULT_CITY", "coimbatore"),
        geocoder_user_agent=_env("GEOCODER_USER_AGENT", "GreenRouteNegotiator/3.0"),
        jwt_secret=secret,
        jwt_ttl_seconds=int(_env("JWT_TTL_SECONDS", str(7 * 24 * 3600))),
        public_web_url=_env("PUBLIC_WEB_URL", "http://localhost:5173").rstrip("/"),
        google_oauth_client_id=_env("GOOGLE_OAUTH_CLIENT_ID") or None,
        google_oauth_client_secret=_env("GOOGLE_OAUTH_CLIENT_SECRET") or None,
        github_oauth_client_id=_env("GITHUB_OAUTH_CLIENT_ID") or None,
        github_oauth_client_secret=_env("GITHUB_OAUTH_CLIENT_SECRET") or None,
        rate_limit_auth_per_min=int(_env("RATE_LIMIT_AUTH_PER_MIN", "10")),
        rate_limit_provider_per_min=int(_env("RATE_LIMIT_PROVIDER_PER_MIN", "60")),
        google_maps_api_key=_env("GOOGLE_MAPS_API_KEY") or None,
        weatherstack_api_key=_env("WEATHERSTACK_API_KEY") or None,
        groq_api_key=_env("GROQ_API_KEY") or None,
        groq_model_explanation=_env("GROQ_MODEL_EXPLANATION", model),
        groq_model_negotiation=_env("GROQ_MODEL_NEGOTIATION", model),
        groq_model_intent=_env("GROQ_MODEL_INTENT", model),
        elevenlabs_api_key=_env("ELEVENLABS_API_KEY") or None,
        elevenlabs_voice_id=_env("ELEVENLABS_VOICE_ID", "SAz9YHcvj6GT2YYXdXww"),
        elevenlabs_model=_env("ELEVENLABS_MODEL") or _env("ELEVENLABS_MODEL_ID", "eleven_turbo_v2_5"),
        elevenlabs_stt_model=_env("ELEVENLABS_STT_MODEL_ID", "scribe_v1"),
        elevenlabs_timeout_s=float(_env("ELEVENLABS_REQUEST_TIMEOUT_S", "20")),
    )
