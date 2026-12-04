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
    db_path: str
    jwt_secret: str
    jwt_ttl_seconds: int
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
    default_origin: tuple[float, float]
    default_destination: tuple[float, float]


def _env(name: str, default: str = "") -> str:
    return os.getenv(name) or default


def _point(prefix: str, lon: str, lat: str) -> tuple[float, float]:
    return float(_env(f"{prefix}_LON", lon)), float(_env(f"{prefix}_LAT", lat))


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    load_dotenv(BACKEND_DIR / ".env")
    db_path = Path(_env("SQLITE_DB_PATH") or _env("PREFERENCE_DB_PATH", "greenroute_preferences.db"))
    secret = _env("JWT_SECRET")
    if len(secret) < 32:
        logging.getLogger(__name__).warning(
            "JWT_SECRET is unset or shorter than 32 characters; using a random key, so logins end on restart"
        )
        secret = secrets.token_hex(32)
    model = "openai/gpt-oss-20b"  # must support forced tool calling
    return Settings(
        environment=_env("GREENROUTE_ENV", "development"),
        log_level=_env("LOG_LEVEL", "INFO"),
        cors_allow_origins=[o.strip() for o in _env("CORS_ALLOW_ORIGINS", DEFAULT_CORS).split(",") if o.strip()],
        db_path=str(db_path if db_path.is_absolute() else BACKEND_DIR / db_path),
        jwt_secret=secret,
        jwt_ttl_seconds=int(_env("JWT_TTL_SECONDS", str(7 * 24 * 3600))),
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
        default_origin=_point("DEFAULT_ORIGIN", "76.9605", "10.9955"),
        default_destination=_point("DEFAULT_DEST", "76.9735", "11.0070"),
    )
