"""Tests run against a temporary database with every external provider faked or unset."""

import json
import os
import tempfile

import httpx
import pytest

os.environ.update(
    SQLITE_DB_PATH=os.path.join(tempfile.mkdtemp(), "test.db"),
    GOOGLE_MAPS_API_KEY="fake-key", WEATHERSTACK_API_KEY="fake-weather", JWT_SECRET="t" * 40,
    GROQ_API_KEY="", ELEVENLABS_API_KEY="", RATE_LIMIT_AUTH_PER_MIN="0", RATE_LIMIT_PROVIDER_PER_MIN="0",
)
for name, value in (("ORIGIN_LON", "76.9605"), ("ORIGIN_LAT", "10.9955"),
                    ("DEST_LON", "76.9735"), ("DEST_LAT", "11.0070")):
    os.environ[f"DEFAULT_{name}"] = value

CHENNAI = {"origin_lon": 80.23, "origin_lat": 13.038, "dest_lon": 80.248, "dest_lat": 13.047}
COIMBATORE = {"origin_lon": 76.9558, "origin_lat": 11.0168, "dest_lon": 76.9725, "dest_lat": 11.0183}
_ROADS = {"DRIVE": (8000, "1200s"), "TWO_WHEELER": (7600, "1100s"), "BICYCLE": (7000, "1900s")}


def encode_polyline(points) -> str:
    out, previous = [], (0, 0)
    for lon, lat in points:
        current = (round(lat * 1e5), round(lon * 1e5))
        for delta in (current[0] - previous[0], current[1] - previous[1]):
            delta = ~(delta << 1) if delta < 0 else delta << 1
            while delta >= 0x20:
                out.append(chr((0x20 | (delta & 0x1F)) + 63))
                delta >>= 5
            out.append(chr(delta + 63))
        previous = current
    return "".join(out)


class World:
    raining = False
    routing_down = False


@pytest.fixture
def world(monkeypatch):
    state = World()

    def respond(request: httpx.Request) -> httpx.Response:
        if request.url.host == "routes.googleapis.com" and not state.routing_down:
            body = json.loads(request.content)
            a, b = (body[k]["location"]["latLng"] for k in ("origin", "destination"))
            points = [(a["longitude"] + (b["longitude"] - a["longitude"]) * i / 6,
                       a["latitude"] + (b["latitude"] - a["latitude"]) * i / 6) for i in range(7)]
            metres, duration = _ROADS[body["travelMode"]]
            return httpx.Response(200, json={"routes": [{
                "distanceMeters": metres, "duration": duration,
                "polyline": {"encodedPolyline": encode_polyline(points)}}]})
        if request.url.host == "api.weatherstack.com":
            return httpx.Response(200, json={"current": {
                "temperature": 29, "precip": 2 if state.raining else 0,
                "weather_descriptions": ["Light Rain" if state.raining else "Sunny"]}})
        return httpx.Response(503)

    real_send = httpx.AsyncClient.send

    async def send(self, request, **kwargs):
        if request.url.host == "testserver":
            return await real_send(self, request, **kwargs)
        response = respond(request)
        response.request = request
        return response

    monkeypatch.setattr(httpx.AsyncClient, "send", send)
    return state


@pytest.fixture
def client(world):
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app, raise_server_exceptions=False) as test_client:
        token = test_client.post("/api/v1/auth/anonymous").json()["access_token"]
        test_client.headers["Authorization"] = f"Bearer {token}"  # a test's own headers take precedence
        yield test_client
