"""Shared HTTP client, WeatherStack, and ElevenLabs speech in both directions."""

import hashlib
import logging
from collections import OrderedDict

import httpx

from app.config import get_settings
from app.core.models import Point
from app.errors import SpeechProviderFailureError, SpeechUnavailableError, VoiceProviderFailureError

logger = logging.getLogger(__name__)

_client: httpx.AsyncClient | None = None
_speech_cache: OrderedDict[str, bytes] = OrderedDict()
_SPEECH_CACHE_SIZE = 64
MAX_NARRATION_CHARS = 1500
MIN_AUDIO_BYTES = 2000  # shorter clips make speech-to-text invent words


def http() -> httpx.AsyncClient:
    """One pooled client, so TLS handshakes are paid once per host instead of once per call."""
    global _client
    if _client is None or _client.is_closed:
        _client = httpx.AsyncClient(timeout=10.0)
    return _client


async def close_http() -> None:
    if _client is not None:
        await _client.aclose()


async def current_weather(point: Point) -> dict | None:
    """Best effort: weather never blocks a trip."""
    key = (get_settings().weatherstack_api_key or "").strip()
    if not key or key.startswith("your-") or "placeholder" in key.lower():
        return None
    try:
        response = await http().get(
            "http://api.weatherstack.com/current",
            params={"access_key": key, "query": f"{point[1]},{point[0]}"}, timeout=3.0,
        )
        current = response.raise_for_status().json()["current"]
        description = (current.get("weather_descriptions") or ["Clear"])[0]
        precip = float(current.get("precip", 0))
        return {
            "temp_c": float(current.get("temperature", 0)),
            "description": description,
            "precip_mm": precip,
            "is_raining": precip > 0 or any(w in description.lower() for w in ("rain", "drizzle", "shower")),
        }
    except Exception as exc:  # the exception text can contain the request URL and key
        logger.info("weather unavailable (%s)", type(exc).__name__)
        return None


async def synthesize(text: str) -> bytes:
    """Text to MP3, cached so replaying a narration costs no quota."""
    settings = get_settings()
    if not settings.elevenlabs_api_key:
        raise SpeechUnavailableError("no speech provider configured (ELEVENLABS_API_KEY unset)")
    key = hashlib.sha256(f"{settings.elevenlabs_voice_id}\x00{text}".encode()).hexdigest()
    if key in _speech_cache:
        _speech_cache.move_to_end(key)
        return _speech_cache[key]
    try:
        response = await http().post(
            f"https://api.elevenlabs.io/v1/text-to-speech/{settings.elevenlabs_voice_id}",
            headers={"xi-api-key": settings.elevenlabs_api_key, "accept": "audio/mpeg"},
            params={"output_format": "mp3_44100_64"},
            json={"text": text, "model_id": settings.elevenlabs_model,
                  "voice_settings": {"stability": 0.55, "similarity_boost": 0.75}},
            timeout=settings.elevenlabs_timeout_s,
        )
    except httpx.RequestError as exc:
        raise SpeechProviderFailureError("could not reach ElevenLabs") from exc
    if response.status_code != 200 or "audio" not in response.headers.get("content-type", ""):
        logger.warning("ElevenLabs TTS failed: %s %s", response.status_code, response.text[:300])
        raise SpeechProviderFailureError(f"ElevenLabs returned {response.status_code}")
    _speech_cache[key] = response.content
    while len(_speech_cache) > _SPEECH_CACHE_SIZE:
        _speech_cache.popitem(last=False)
    return response.content


async def transcribe(audio: bytes, filename: str) -> str:
    settings = get_settings()
    if not settings.elevenlabs_api_key:
        raise VoiceProviderFailureError("Voice input is not configured on the server.")
    if len(audio) < MIN_AUDIO_BYTES:
        raise VoiceProviderFailureError("That recording was too short to hear. Hold the mic button while you speak.")
    try:
        response = await http().post(
            "https://api.elevenlabs.io/v1/speech-to-text",
            headers={"xi-api-key": settings.elevenlabs_api_key},
            files={"file": (filename, audio)},
            # English is pinned so local place names come back geocodable.
            data={"model_id": settings.elevenlabs_stt_model, "diarize": "false",
                  "tag_audio_events": "false", "language_code": "eng"},
            timeout=30.0,
        )
        text = (response.raise_for_status().json().get("text") or "").strip()
    except Exception as exc:
        logger.warning("transcription failed: %s", exc)
        raise VoiceProviderFailureError("Transcription failed. Please try again.") from exc
    if not text:
        raise VoiceProviderFailureError("Nothing was transcribed from that recording.")
    return text
