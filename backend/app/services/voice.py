"""Spoken commands: words -> intent -> coordinates, and a spoken recommendation back."""

import logging
import re
import time
import uuid

from app import schemas
from app.config import get_settings
from app.core.models import PRESETS, Point, Trip, mode_name
from app.errors import ClipNotFoundError, DecisionFailureError, GreenRouteError, LLMFailureError
from app.services import llm
from app.services.external import http, synthesize

logger = logging.getLogger(__name__)

_INTENT_SYSTEM = """You extract travel intent from one speech-to-text sentence, which may be unpunctuated and \
misrecognised. Indian place names are common. Extract ONLY what was said; never invent a destination -- null is \
better than a guess. destination_query is the place name alone. origin_query only if a start was explicitly \
named ("from here" is null). priority only if stated: speed, cost, carbon or balanced. is_trip_request is false \
only if the sentence is not about travelling."""

_DESTINATION_PATTERNS = [
    r"\bfrom\s+(?P<origin>.+?)\s+to\s+(?P<dest>.+)$",
    r"\bi(?:'d)?\s+(?:want|need|have|would\s+like|like|wanna)(?:\s+to)?\s+"
    r"(?:(?:go|get|travel)\s+to|reach|be\s+at)\s+(?P<dest>.+)$",
    r"\b(?:take|bring|get|drive|send)\s+me\s+to\s+(?P<dest>.+)$",
    r"\b(?:how\s+do\s+i\s+(?:get\s+to|reach)|what's\s+the\s+best\s+way\s+to(?:\s+reach)?)\s+(?P<dest>.+)$",
    r"\b(?:navigate|route|directions?)\s+to\s+(?P<dest>.+)$",
    r"\b(?:i'?m\s+going\s+to|let'?s\s+go\s+to|going\s+to|go\s+to|head\s+to|travel\s+to)\s+(?P<dest>.+)$",
]
_PRIORITY_CUES = {
    "speed": r"\b(fastest|quickest|quickly|fast as possible|in a hurry|running late|asap)\b",
    "cost": r"\b(cheapest|cheaply|cheap|save money|low cost|budget|affordable)\b",
    "carbon": r"\b(greenest|eco[ -]?friendly|eco mode|emissions?|carbon|pollut\w*"
              r"|environment(?:al|ally)?|sustainab\w*)\b",
    "balanced": r"\b(balanced|don'?t mind|no preference)\b",
}
_TRAILING_NOISE = re.compile(
    r"(?:\s*,?\s*(?:please|thanks|thank you)|\s+as\s+(?:fast|quick|cheap|soon)\s+as\s+possible"
    r"|\s+(?:the\s+)?(?:fastest|quickest|cheapest|greenest|balanced)(?:\s+way|\s+route)?"
    r"|\s+(?:i'?m\s+)?(?:in\s+a\s+hurry|running\s+late)"
    r"|\s+from\s+(?:here|my\s+(?:current\s+)?location|current\s+location|where\s+i\s+am)"
    r"|\s+(?:by|via|using|on)\s+(?:the\s+|a\s+)?"
    r"(?:car|bus|metro|train|cycle|bicycle|bike|two[ -]?wheeler|scooter|shared\s+(?:car|ride))"
    r"|\s+(?:cheaply|quickly|asap)|\s+(?:avoiding|with\s+(?:less|low))\s+(?:pollution|emissions)"
    r"|\s+right\s+now|\s+now|\s+today)+\s*$",
    re.IGNORECASE,
)
_HERE = re.compile(r"^(?:here|my\s+(?:current\s+)?location|where\s+i\s+am|current\s+location|my\s+place)$", re.I)


def _place_name(raw: object) -> str | None:
    if not isinstance(raw, str):
        return None
    text = _TRAILING_NOISE.sub("", raw.strip().rstrip(".!?,")).rstrip(" .!?,")
    text = re.sub(r"^(?:the|a|an)\s+", "", text, flags=re.I).strip()
    if len(text) < 2 or text.lower() in {"null", "none", "unknown"} or _HERE.match(text):
        return None
    return text.title() if text.islower() else text


def parse_heuristic(transcript: str) -> dict:
    text = transcript.strip().rstrip(".!?")
    match = next((m for p in _DESTINATION_PATTERNS if (m := re.search(p, text, re.I))), None)
    found = match.groupdict() if match else {}
    destination = _place_name(found.get("dest"))
    # A place name is not a preference: "take me to the Budget Hotel" asks for nothing cheap.
    wishes = re.sub(re.escape(destination), " ", text, flags=re.I) if destination else text
    priority = next((k for k, pattern in _PRIORITY_CUES.items() if re.search(pattern, wishes, re.I)), None)
    return {
        "destination_query": destination, "origin_query": _place_name(found.get("origin")), "priority": priority,
        "is_trip_request": destination is not None
        or bool(re.search(r"\b(go|travel|trip|route|drive|ride|reach|navigate|get)\b", text, re.I)),
    }


async def _parse_intent(transcript: str) -> tuple[dict, str]:
    nullable = {"type": ["string", "null"]}
    schema = llm._object(destination_query=nullable, origin_query=nullable, priority=nullable,
                         is_trip_request={"type": "boolean"})
    try:
        args = await llm.call_tool(get_settings().groq_model_intent, _INTENT_SYSTEM, transcript,
                                   "submit_travel_intent", schema, 0.0)
    except LLMFailureError as exc:
        logger.info("intent parser falling back: %s", exc)
        return parse_heuristic(transcript), "heuristic"
    priority = args.get("priority")
    return {
        "destination_query": _place_name(args.get("destination_query")),
        "origin_query": _place_name(args.get("origin_query")),
        "priority": priority if priority in PRESETS else None,
        "is_trip_request": bool(args.get("is_trip_request", True)),
    }, "groq"


async def _google_geocode(params: dict) -> list[schemas.Place]:
    key = get_settings().google_maps_api_key
    if not key:
        raise LookupError("no Google key")
    response = await http().get("https://maps.googleapis.com/maps/api/geocode/json",
                                params={**params, "key": key}, timeout=8.0)
    payload = response.raise_for_status().json()
    if payload.get("status") not in ("OK", "ZERO_RESULTS"):
        raise LookupError(f"Google geocoding returned {payload.get('status')}")
    return [schemas.Place(label=r["formatted_address"], lon=r["geometry"]["location"]["lng"],
                          lat=r["geometry"]["location"]["lat"]) for r in payload["results"][:1]]


async def _nominatim(path: str, params: dict) -> list[schemas.Place]:
    response = await http().get(
        f"https://nominatim.openstreetmap.org/{path}", params={**params, "format": "json"},
        headers={"User-Agent": "GreenRouteNegotiator/1.0", "Accept-Language": "en"}, timeout=8.0,
    )
    payload = response.raise_for_status().json()
    items = payload if isinstance(payload, list) else [payload]
    return [schemas.Place(label=i["display_name"], lon=i["lon"], lat=i["lat"]) for i in items[:1] if "lat" in i]


async def _lookup(google: dict, nominatim: tuple[str, dict]) -> schemas.Place | None:
    """Google first, OpenStreetMap if Google is unavailable. None means no match."""
    for attempt in (lambda: _google_geocode(google), lambda: _nominatim(*nominatim)):
        try:
            return next(iter(await attempt()), None)
        except Exception as exc:
            logger.info("geocoder unavailable: %s", type(exc).__name__)
    return None


async def geocode(query: str, near: Point | None) -> schemas.Place | None:
    google: dict = {"address": query}
    osm: dict = {"q": query, "limit": 1}
    if near:  # bias toward the user's own region
        lon, lat = near
        google["bounds"] = f"{lat - 0.5},{lon - 0.5}|{lat + 0.5},{lon + 0.5}"
        osm.update(viewbox=f"{lon - 0.5},{lat + 0.5},{lon + 0.5},{lat - 0.5}", bounded=0)
    return await _lookup(google, ("search", osm))


async def reverse_geocode(point: Point) -> schemas.Place:
    lon, lat = point
    place = await _lookup({"latlng": f"{lat},{lon}"}, ("reverse", {"lon": lon, "lat": lat, "zoom": 16}))
    label = place.label if place else "Your current location"
    return schemas.Place(label=label, lon=lon, lat=lat)  # keep the exact GPS fix


async def interpret(body: schemas.VoiceInterpretRequest) -> schemas.VoiceInterpretResponse:
    device = None
    if body.device_lon is not None and body.device_lat is not None:
        device = (body.device_lon, body.device_lat)
    intent, provider = await _parse_intent(body.transcript)
    origin = destination = None
    query = intent["destination_query"]
    if not intent["is_trip_request"]:
        clarification = "That didn't sound like a trip. Try saying where you want to go."
    else:
        if intent["origin_query"]:  # a spoken start overrides GPS
            origin = await geocode(intent["origin_query"], device)
        if origin is None and device:
            origin = await reverse_geocode(device)
        destination = await geocode(query, device) if query else None
        if destination is None:
            clarification = (f'I couldn\'t find a place called "{query}". Try saying it again.' if query
                             else 'I didn\'t catch where you want to go. Try "take me to Anna Nagar".')
        elif origin is None:
            clarification = 'I know where you\'re going, but not where you are. Turn on location, or say ' \
                            '"from ... to ...".'
        else:
            clarification = None
    return schemas.VoiceInterpretResponse(
        transcript=body.transcript, origin=origin, destination=destination, destination_query=query,
        stated_priority=intent["priority"], is_trip_request=intent["is_trip_request"],
        clarification=clarification, intent_provider=provider,
    )


# --- narration ---------------------------------------------------------------------------------

_SPOKEN_MODE = {"car": "a car", "two_wheeler": "a two-wheeler", "cycling": "your bicycle", "bus": "the bus",
                "metro": "the metro", "shared_car": "a shared car"}
_SPOKEN_ACTION = {"RECOMMEND": "taking", "SWITCH": "switching to", "STAY": "sticking with"}
_PRIORITY_PHRASE = {"speed": "you're in a hurry", "cost": "you want to keep the cost down",
                    "carbon": "you want the greenest option"}


def _join(items: list[str]) -> str:
    if len(items) < 3:
        return " and ".join(items)
    return f"{', '.join(items[:-1])}, and {items[-1]}"


def build_script(trip: Trip, destination_label: str | None, priority: str | None) -> str:
    """Built from the trip's own numbers, never by an LLM: a listener cannot check them on screen."""
    verdict, metrics = trip.evaluation.verdict, trip.evaluation.metrics
    mode = verdict.recommended_mode
    best = metrics.get(mode)
    if best is None or not best.usable:
        raise DecisionFailureError("this trip has no usable recommendation to read out")
    destination = ", ".join([p.strip() for p in (destination_label or "").split(",") if p.strip()][:2])
    because = f", since {_PRIORITY_PHRASE[priority]}" if priority in _PRIORITY_PHRASE else ""
    action = f"{_SPOKEN_ACTION[verdict.decision]} {_SPOKEN_MODE[mode]}"
    parts = [f"To reach {destination or 'your destination'}{because}, I recommend {action}."]
    cost, carbon = round(best.estimated_cost_inr), round(best.estimated_carbon_g)
    parts.append("It takes " + _join([
        f"about {round(best.duration_min)} minutes",
        f"costs around {cost} rupees" if cost else "costs nothing",
        f"emits about {carbon} grams of CO2" if carbon else "produces no emissions",
    ]) + ".")
    parts += [f"I've ruled out {mode_name(m)} because of {cause}." for m, cause in verdict.blocked.items()]
    car = metrics.get("car")
    if mode != "car" and car and car.usable:
        savings = [f"{round(d)} {unit}" for d, unit in (
            (car.estimated_cost_inr - best.estimated_cost_inr, "rupees"),
            (car.estimated_carbon_g - best.estimated_carbon_g, "grams of CO2")) if d >= 1]
        if savings:
            parts.append(f"Compared with driving, that saves you {_join(savings)}.")
    parts.append("Tap a mode to confirm, and I'll remember what you prefer.")
    return " ".join(parts)


_CLIP_TTL_S = 600
_MAX_CLIPS = 64
_clips: dict[str, tuple[float, bytes]] = {}


def _store_clip(audio: bytes) -> str:
    now = time.monotonic()
    for key in [k for k, (at, _) in _clips.items() if now - at > _CLIP_TTL_S]:
        del _clips[key]
    while len(_clips) >= _MAX_CLIPS:
        del _clips[next(iter(_clips))]
    clip_id = uuid.uuid4().hex
    _clips[clip_id] = (now, audio)
    return clip_id


def get_clip(clip_id: str) -> bytes:
    stored = _clips.get(clip_id)
    if stored is None or time.monotonic() - stored[0] > _CLIP_TTL_S:
        raise ClipNotFoundError("That audio clip has expired. Request narration again.")
    return stored[1]


async def narrate(trip: Trip, body: schemas.VoiceNarrationRequest) -> schemas.VoiceNarrationResponse:
    """Speech is best effort: without it the phone reads the same script itself."""
    script = build_script(trip, body.destination_label, body.spoken_priority)
    try:
        audio = await synthesize(script)
    except GreenRouteError as exc:
        logger.info("narration without server audio: %s", exc)
        return schemas.VoiceNarrationResponse(script=script, speech_url=None, provider="device-fallback")
    return schemas.VoiceNarrationResponse(
        script=script, speech_url=f"/api/v1/voice/speech/{_store_clip(audio)}", provider="elevenlabs")
