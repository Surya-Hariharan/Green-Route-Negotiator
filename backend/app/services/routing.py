"""Google Routes for road modes. Bus and metro are estimated from demo stations, and only in demo mode."""

import asyncio
import logging
import math

import httpx

from app import seeds
from app.config import get_settings
from app.core.geo import km_between
from app.core.models import Point, RateCard, RouteMetrics
from app.core.options import segments, transit_legs, walk
from app.errors import RoutingUnavailableError
from app.services.external import http

logger = logging.getLogger(__name__)

_ROUTES_URL = "https://routes.googleapis.com/directions/v2:computeRoutes"
_GOOGLE_MODE = {"car": "DRIVE", "two_wheeler": "TWO_WHEELER", "cycling": "BICYCLE"}
_STATION_RADIUS_KM = 3.0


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


async def _google_route(mode: str, origin: Point, destination: Point, card: RateCard) -> RouteMetrics:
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
        proxy = await _google_route("two_wheeler", origin, destination, card)
        return proxy.model_copy(update={
            "mode": mode, "source": "cycling-estimated",
            "duration_min": round(proxy.distance_km / card.cycling_kmh * 60, 2),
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


def _demo_route(mode: str, origin: Point, destination: Point) -> RouteMetrics | None:
    """The recorded route for the demo trip. Demo mode only."""
    if not get_settings().demo_mode:
        return None
    trip = seeds.load("demo")["trip"]
    ends = ((origin, trip["origin"]), (destination, trip["destination"]))
    if any(math.dist(point, (place["lon"], place["lat"])) > trip["tolerance_deg"] for point, place in ends):
        return None
    return RouteMetrics(mode=mode, source="demo", **trip["fallback_routes"][mode])


async def _road_route(mode: str, origin: Point, destination: Point, card: RateCard) -> RouteMetrics:
    try:
        return await _google_route(mode, origin, destination, card)
    except Exception as exc:
        if recorded := _demo_route(mode, origin, destination):
            return recorded
        logger.warning("no %s route: %s", mode, exc)
        return RouteMetrics(mode=mode)


def _nearby(stations: list[Point], point) -> Point | None:
    nearest = min(stations, key=lambda s: km_between(s, point), default=None)
    return nearest if nearest and km_between(nearest, point) <= _STATION_RADIUS_KM else None


def _transit_route(
    mode: str, car: RouteMetrics, card: RateCard, stations: list[Point], slowdown: float, stop_count: int
) -> RouteMetrics:
    """An estimate, not a timetable, so it exists only in demo mode until a real transit source is connected."""
    points = (car.geometry or {}).get("coordinates")
    if not get_settings().demo_mode or not car.distance_km or car.duration_min is None or not points:
        return RouteMetrics(mode=mode)
    start, end = _nearby(stations, points[0]), _nearby(stations, points[-1])
    if start and end and start != end:
        step = max(1, len(points) // (stop_count - 1))
        middle = [tuple(points[min(i * step, len(points) - 1)]) for i in range(1, stop_count - 1)]
        stops = [start, *middle, end]
        distance = round(sum(km_between(a, b) for a, b in zip(stops, stops[1:], strict=False)), 2)
        minutes = car.duration_min * slowdown * distance / car.distance_km  # the road's pace over the transit path
        walks = walk(km_between(points[0], start), card), walk(km_between(end, points[-1]), card)
        pattern = ("clear",) if mode == "metro" else ("mild", "heavy")
        geometry = {"type": "LineString", "coordinates": [list(s) for s in stops]}
        traffic = segments(stops, pattern)
    elif mode == "metro":  # never invent a metro where no station is known
        return RouteMetrics(mode=mode)
    else:
        stops, distance, minutes = None, car.distance_km, car.duration_min * slowdown
        walks = (walk(card.unknown_stop_walk_km / card.walk_detour, card),) * 2
        geometry, traffic = car.geometry, car.traffic_segments
    wait = card.modes[mode].wait_min
    return RouteMetrics(
        mode=mode, distance_km=distance, duration_min=round(minutes, 3),
        legs=transit_legs(wait, walks[0], minutes, distance, walks[1]), stops=stops, geometry=geometry,
        traffic_segments=traffic, source="simulated-transit",
    )


async def route_all_modes(
    origin: Point, destination: Point, card: RateCard, stations: dict[str, list[Point]]
) -> dict[str, RouteMetrics]:
    road = await asyncio.gather(*(_road_route(m, origin, destination, card) for m in _GOOGLE_MODE))
    routes = {r.mode: r for r in road}
    for mode, slowdown, stop_count in (("bus", 1.5, 4), ("metro", 0.8, 3)):
        routes[mode] = _transit_route(mode, routes["car"], card, stations.get(mode, []), slowdown, stop_count)
    if all(r.distance_km is None for r in routes.values()):
        raise RoutingUnavailableError("No route could be computed for this trip. Please try again.")
    return routes
