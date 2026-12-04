"""Place names to coordinates and back: Google first, OpenStreetMap when Google is unavailable."""

import logging
import time
from collections import OrderedDict

from app import schemas
from app.config import get_settings
from app.core.models import City, Point
from app.services.external import http

logger = logging.getLogger(__name__)

SEARCH_LIMIT = 5
_CACHE_SIZE = 256
_CACHE_TTL_S = 3600
_cache: OrderedDict[tuple, tuple[float, list]] = OrderedDict()


async def _google(params: dict, limit: int) -> list[schemas.Place]:
    key = get_settings().google_maps_api_key
    if not key:
        raise LookupError("no Google key")
    response = await http().get("https://maps.googleapis.com/maps/api/geocode/json",
                                params={**params, "key": key}, timeout=8.0)
    payload = response.raise_for_status().json()
    if payload.get("status") not in ("OK", "ZERO_RESULTS"):
        raise LookupError(f"Google geocoding returned {payload.get('status')}")
    return [schemas.Place(label=r["formatted_address"], lon=r["geometry"]["location"]["lng"],
                          lat=r["geometry"]["location"]["lat"]) for r in payload["results"][:limit]]


async def _nominatim(path: str, params: dict, limit: int) -> list[schemas.Place]:
    response = await http().get(
        f"https://nominatim.openstreetmap.org/{path}", params={**params, "format": "json"},
        headers={"User-Agent": get_settings().geocoder_user_agent, "Accept-Language": "en"}, timeout=8.0,
    )
    payload = response.raise_for_status().json()
    items = payload if isinstance(payload, list) else [payload]
    return [schemas.Place(label=i["display_name"], lon=i["lon"], lat=i["lat"]) for i in items[:limit] if "lat" in i]


async def _lookup(google: dict, nominatim: tuple[str, dict], limit: int) -> list[schemas.Place]:
    """An empty list means no match, or that neither provider answered."""
    key = (tuple(sorted(google.items())), limit)
    now = time.monotonic()
    if (hit := _cache.get(key)) and now - hit[0] < _CACHE_TTL_S:
        return hit[1]
    for attempt in (lambda: _google(google, limit), lambda: _nominatim(*nominatim, limit)):
        try:
            found = await attempt()
        except Exception as exc:
            logger.info("geocoder unavailable: %s", type(exc).__name__)
            continue
        _cache[key] = (now, found)
        while len(_cache) > _CACHE_SIZE:
            _cache.popitem(last=False)
        return found
    return []


def _query(text: str, near: Point | None, country: str | None, limit: int) -> tuple[dict, tuple[str, dict]]:
    google: dict = {"address": text}
    osm: dict = {"q": text, "limit": limit}
    if near:  # bias toward the user's own region
        lon, lat = near
        google["bounds"] = f"{lat - 0.5},{lon - 0.5}|{lat + 0.5},{lon + 0.5}"
        osm.update(viewbox=f"{lon - 0.5},{lat + 0.5},{lon + 0.5},{lat - 0.5}", bounded=0)
    if country:
        google["region"] = country.lower()
        osm["countrycodes"] = country.lower()
    return google, ("search", osm)


async def geocode(text: str, near: Point | None) -> schemas.Place | None:
    return next(iter(await _lookup(*_query(text, near, None, 1), 1)), None)


async def search(text: str, near: Point | None, city: City) -> list[schemas.Place]:
    """Several candidates for a place picker, biased to the caller's position or else to the city."""
    return await _lookup(*_query(text.strip(), near or city.center, city.country_code, SEARCH_LIMIT), SEARCH_LIMIT)


async def reverse(point: Point) -> schemas.Place:
    lon, lat = point
    found = await _lookup({"latlng": f"{lat},{lon}"}, ("reverse", {"lon": lon, "lat": lat, "zoom": 16}), 1)
    label = found[0].label if found else "Your current location"
    return schemas.Place(label=label, lon=lon, lat=lat)  # keep the exact GPS fix
