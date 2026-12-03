"""End-to-end flows and the response fields the web and mobile clients rely on."""

import uuid

from tests.conftest import CHENNAI, COIMBATORE


def baseline(client, trip=CHENNAI, headers=None, **extra):
    body = {"user_id": f"anon-{uuid.uuid4()}", **trip, **extra}
    return client.post("/api/v1/trips/baseline", json=body, headers=headers or {})


def signup(client, name="A"):
    response = client.post("/api/v1/auth/signup", json={
        "identifier": f"{uuid.uuid4().hex}@x.com", "password": "password123", "name": name})
    data = response.json()
    return data["user"]["id"], {"Authorization": f"Bearer {data['access_token']}"}


def test_full_trip_flow(client, world):
    world.raining = True
    data = baseline(client, aqi=180).json()
    assert {"trip_id", "modes", "raw_modes", "adjustments", "utilities", "excluded", "best_mode",
            "preference", "weights_used", "current_mode"} <= data.keys()
    assert data["weather"]["is_raining"]
    assert any(p["agent"] == "weather" for p in data["adjustments"]["proposals"])
    trip = f"/api/v1/trips/{data['trip_id']}"

    talk = client.post(f"{trip}/negotiation").json()
    assert talk["coordinator"]["winner"] == talk["computed_winner"] == data["best_mode"]
    assert len(talk["round_1"]) == len(talk["round_2"]) == 4
    assert client.post(f"{trip}/explanation", json={}).json()["decision"] == "RECOMMEND"
    assert "candidates" in client.post(f"{trip}/cooperation?departure_hour=8.5").json()

    other = next(m for m in data["utilities"] if m != data["best_mode"])
    first = client.post(f"{trip}/selection", json={"selected_mode": other}).json()
    again = client.post(f"{trip}/selection", json={"selected_mode": other}).json()
    assert first["weights_changed"] and not again["weights_changed"]
    assert again["preference"]["trip_count"] == 1

    surge = client.post(f"{trip}/condition-change").json()
    cycling = {m["mode"]: m for m in surge["after"]["modes"]}["cycling"]
    assert cycling["duration_min"] == next(m for m in data["modes"] if m["mode"] == "cycling")["duration_min"]
    assert surge["switch_decision"]["decision"] in ("SWITCH", "STAY")
    answer = client.post(f"{trip}/explanation", json={"objection_category": "is_traffic_real"}).json()
    assert "simulated" in answer["summary"]


def test_transit_is_not_invented_far_from_known_stations(client):
    data = baseline(client, COIMBATORE).json()
    modes = {m["mode"]: m for m in data["modes"]}
    assert modes["metro"]["available"] is False
    assert modes["bus"]["distance_km"] == 8.0 and modes["bus"]["stops"] is None
    assert modes["bus"]["routing_source"] == "simulated-transit"


def test_routing_outage_is_an_error_not_an_empty_trip(client, world):
    world.routing_down = True
    response = baseline(client)
    assert response.status_code == 502
    assert response.json()["error_code"] == "RoutingUnavailableError"


def test_account_trips_follow_the_token(client):
    user_id, headers = signup(client)
    assert baseline(client, user_id=user_id).status_code == 401  # cannot claim an account without a token
    trip = baseline(client, headers=headers).json()  # token wins over the claimed anonymous id
    assert trip["preference"]["user_id"] == user_id
    url = f"/api/v1/trips/{trip['trip_id']}/selection"
    choice = {"selected_mode": trip["best_mode"]}
    assert client.post(url, json=choice).status_code == 403
    assert client.post(url, json=choice, headers=signup(client, "B")[1]).status_code == 403
    assert client.post(url, json=choice, headers=headers).status_code == 200
    history = client.get("/api/v1/users/me/history", headers=headers).json()
    assert [j["trip_id"] for j in history] == [trip["trip_id"]]
    assert history[0]["created_at"].endswith("Z") and history[0]["route_geometry"]
    assert client.get("/api/v1/users/me/impact", headers=headers).json()["total_trips"] == 1
    assert client.get("/api/v1/users/me/preference", headers=headers).json()["has_learned"] is False
    assert client.put("/api/v1/users/me", json={"name": "C"}, headers=headers).json()["user"]["name"] == "C"
    assert client.get("/api/v1/users/me").status_code == 401


def test_validation_and_error_shape(client):
    assert baseline(client, current_mode="boat").status_code == 400
    missing = client.post("/api/v1/trips/nope/negotiation")
    assert missing.status_code == 404 and missing.json()["error_code"] == "TripNotFoundError"
    assert client.post("/api/v1/auth/signup",
                       json={"identifier": "a@b.com", "password": "short", "name": "A"}).status_code == 422
    assert client.post("/api/v1/auth/login",
                       json={"identifier": "nobody@x.com", "password": "password123"}).json()["detail"]


def test_voice_flow_without_providers(client):
    audio = {"file": ("utterance.m4a", b"0" * 4000, "audio/m4a")}
    failed = client.post("/api/v1/voice/transcribe", files=audio)
    assert failed.status_code == 502 and failed.json()["message"]

    heard = client.post("/api/v1/voice/interpret", json={
        "transcript": "what is the weather", "device_lon": 80.23, "device_lat": 13.03}).json()
    assert heard["is_trip_request"] is False and heard["clarification"]

    trip = baseline(client).json()
    spoken = client.post("/api/v1/voice/narrate", json={
        "trip_id": trip["trip_id"], "destination_label": "T Nagar, Chennai, India"}).json()
    assert spoken["provider"] == "device-fallback" and spoken["speech_url"] is None
    assert spoken["script"].startswith("To reach T Nagar, Chennai, I recommend taking")
    assert client.get("/api/v1/voice/speech/unknown").status_code == 404
    assert client.get("/api/v1/speech/status").json()["enabled"] is False
    assert client.post("/api/v1/speech/narrate", json={"text": "hi"}).status_code == 503
