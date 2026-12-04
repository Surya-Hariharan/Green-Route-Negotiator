"""Google Routes for road modes; bus and metro are simulated from the car route."""

import asyncio
import logging
import math

import httpx

from app.config import get_settings
from app.core.models import Point, RouteMetrics
from app.core.options import UNKNOWN_STOP_WALK_KM, WALK_DETOUR, transit_legs, walk
from app.errors import RoutingUnavailableError
from app.services.external import http

logger = logging.getLogger(__name__)

_ROUTES_URL = "https://routes.googleapis.com/directions/v2:computeRoutes"
_GOOGLE_MODE = {"car": "DRIVE", "two_wheeler": "TWO_WHEELER", "cycling": "BICYCLE"}
_CYCLING_KMH = 15.0
_STATION_RADIUS_KM = 3.0
_DEMO_TOLERANCE_DEG = 0.0015
_DEMO_ROUTES = {"car": (2.31, 5.8), "two_wheeler": (2.28, 6.6), "cycling": (2.05, 10.9)}  # (km, min)

# Station coverage is limited to central Chennai.
_STATIONS = {
    "metro": [(80.235, 13.040), (80.245, 13.048), (80.225, 13.020), (80.240, 13.055), (80.250, 13.030),
              (80.220, 13.045)],
    "bus": [(80.230, 13.038), (80.248, 13.045), (80.222, 13.022), (80.238, 13.058), (80.255, 13.032),
            (80.225, 13.042)],
}


def km_between(a: Point, b: Point) -> float:
    lon1, lat1, lon2, lat2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 6371.0 * 2 * math.asin(math.sqrt(h))


def segments(points: list, pattern: tuple[str, ...] = ("clear", "mild", "heavy")) -> list[dict]:
    """Illustrative traffic colouring; not live traffic data."""
    return [{"start_idx": i, "end_idx": i + 1, "level": pattern[i % len(pattern)]} for i in range(len(points) - 1)]


def decode_polyline(encoded: str) -> list[list[float]]:
    values, current, shift = [], 0, 0
    for char in encoded:
        chunk = ord(char) - 63
        current |= (chunk & 31) << shift
        shift += 5
        if chunk < 32:
            values.append(~(current >> 1) if current & 1 else current >> 1)
            current, shift = 0, 0
    points, lat, lng = [], 0, 0
    for dlat, dlng in zip(values[::2], values[1::2], strict=False):
        lat, lng = lat + dlat, lng + dlng
        points.append([lng / 1e5, lat / 1e5])
    return points


async def _google_route(mode: str, origin: Point, destination: Point) -> RouteMetrics:
    key = get_settings().google_maps_api_key
    if not key:
        raise RoutingUnavailableError("GOOGLE_MAPS_API_KEY is not set")
    ends = {name: {"location": {"latLng": {"latitude": p[1], "longitude": p[0]}}}
            for name, p in (("origin", origin), ("destination", destination))}
    try:
        response = await http().post(
            _ROUTES_URL,
            headers={"X-Goog-Api-Key": key,
                     "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline"},
            json={**ends, "travelMode": _GOOGLE_MODE[mode]},
        )
        routes = response.raise_for_status().json().get("routes", [])
    except (httpx.HTTPError, ValueError) as exc:
        body = exc.response.text[:300] if isinstance(exc, httpx.HTTPStatusError) else str(exc)
        logger.error("Google Routes failed for %s: %s", mode, body)
        raise RoutingUnavailableError("Google Maps routing is unavailable.") from exc

    if not routes:
        if mode != "cycling":
            raise RoutingUnavailableError(f"No route found for {mode}.")
        proxy = await _google_route("two_wheeler", origin, destination)
        return proxy.model_copy(update={
            "mode": mode, "source": "cycling-estimated",
            "duration_min": round(proxy.distance_km / _CYCLING_KMH * 60, 2),
        })
    route = routes[0]
    encoded = route.get("polyline", {}).get("encodedPolyline")
    points = decode_polyline(encoded) if encoded else None
    return RouteMetrics(
        mode=mode,
        distance_km=round(float(route.get("distanceMeters", 0)) / 1000, 2),
        duration_min=round(float(route.get("duration", "0s").rstrip("s")) / 60, 2),
        geometry={"type": "LineString", "coordinates": points} if points else None,
        traffic_segments=segments(points) if points else None,
        source="google-live",
    )


def _is_demo_trip(origin: Point, destination: Point) -> bool:
    settings = get_settings()
    return (math.dist(origin, settings.default_origin) <= _DEMO_TOLERANCE_DEG
            and math.dist(destination, settings.default_destination) <= _DEMO_TOLERANCE_DEG)


async def _road_route(mode: str, origin: Point, destination: Point) -> RouteMetrics:
    try:
        return await _google_route(mode, origin, destination)
    except Exception as exc:
        if _is_demo_trip(origin, destination):
            km, minutes = _DEMO_ROUTES[mode]
            return RouteMetrics(mode=mode, distance_km=km, duration_min=minutes, source="cache")
        logger.warning("no %s route: %s", mode, exc)
        return RouteMetrics(mode=mode)


def _nearby_station(mode: str, point) -> Point | None:
    nearest = min(_STATIONS[mode], key=lambda s: km_between(s, point))
    return nearest if km_between(nearest, point) <= _STATION_RADIUS_KM else None


def _transit_route(mode: str, car: RouteMetrics, slowdown: float, stop_count: int) -> RouteMetrics:
    points = (car.geometry or {}).get("coordinates")
    if not car.distance_km or car.duration_min is None or not points:
        return RouteMetrics(mode=mode)
    start, end = _nearby_station(mode, points[0]), _nearby_station(mode, points[-1])
    if start and end and start != end:
        step = max(1, len(points) // (stop_count - 1))
        middle = [tuple(points[min(i * step, len(points) - 1)]) for i in range(1, stop_count - 1)]
        stops = [start, *middle, end]
        distance = round(sum(km_between(a, b) for a, b in zip(stops, stops[1:], strict=False)), 2)
        minutes = car.duration_min * slowdown * distance / car.distance_km  # the road's pace over the transit path
        walks = walk(km_between(points[0], start)), walk(km_between(end, points[-1]))
        pattern = ("clear",) if mode == "metro" else ("mild", "heavy")
        geometry = {"type": "LineString", "coordinates": [list(s) for s in stops]}
        traffic = segments(stops, pattern)
    elif mode == "metro":  # never invent a metro where no station is known
        return RouteMetrics(mode=mode)
    else:
        stops, distance, minutes = None, car.distance_km, car.duration_min * slowdown
        walks = (walk(UNKNOWN_STOP_WALK_KM / WALK_DETOUR),) * 2
        geometry, traffic = car.geometry, car.traffic_segments
    return RouteMetrics(
        mode=mode, distance_km=distance, duration_min=round(minutes, 3),
        legs=transit_legs(mode, walks[0], minutes, distance, walks[1]), stops=stops, geometry=geometry,
        traffic_segments=traffic, source="simulated-transit",
    )


async def route_all_modes(origin: Point, destination: Point) -> dict[str, RouteMetrics]:
    road = await asyncio.gather(*(_road_route(m, origin, destination) for m in _GOOGLE_MODE))
    routes = {r.mode: r for r in road}
    routes["bus"] = _transit_route("bus", routes["car"], 1.5, 4)
    routes["metro"] = _transit_route("metro", routes["car"], 0.8, 3)
    if all(r.distance_km is None for r in routes.values()):
        raise RoutingUnavailableError("No route could be computed for this trip. Please try again.")
    return routes
