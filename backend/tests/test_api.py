"""End-to-end flows and the response fields the web and mobile clients rely on."""

import dataclasses
import uuid

import pytest

from app.core.models import TRACKED_MODES
from tests.conftest import CHENNAI, COIMBATORE


def baseline(client, trip=CHENNAI, headers=None, **extra):
    body = {**trip, **extra}
    return client.post("/api/v1/trips/baseline", json=body, headers=headers or {})


def signup(client, name="A"):
    response = client.post("/api/v1/auth/signup", json={
        "identifier": f"{uuid.uuid4().hex}@x.com", "password": "password123", "name": name})
    data = response.json()
    return data["user"]["id"], {"Authorization": f"Bearer {data['access_token']}"}


def test_full_trip_flow(client, world):
    world.raining = True
    data = baseline(client, aqi=180).json()
    assert {"trip_id", "modes", "raw_modes", "adjustments", "scores", "excluded", "verdict",
            "preference", "weights_used", "current_mode"} <= data.keys()
    assert data["weather"]["is_raining"]
    assert any(p["agent"] == "conditions" for p in data["adjustments"]["proposals"])
    trip = f"/api/v1/trips/{data['trip_id']}"

    talk = client.post(f"{trip}/negotiation").json()
    best = data["verdict"]["recommended_mode"]
    assert talk["coordinator"]["winner"] == talk["verdict"]["recommended_mode"] == best
    assert len(talk["round_1"]) == len(talk["round_2"]) == 4
    assert client.post(f"{trip}/explanation", json={}).json()["decision"] == "RECOMMEND"
    assert "candidates" in client.post(f"{trip}/cooperation?departure_hour=8.5").json()

    other = next(m for m in data["scores"] if m != best)
    first = client.post(f"{trip}/selection", json={"selected_mode": other}).json()
    again = client.post(f"{trip}/selection", json={"selected_mode": other}).json()
    assert first["weights_changed"] and not again["weights_changed"]
    assert again["preference"]["trip_count"] == 1

    surge = client.post(f"{trip}/condition-change").json()
    cycling = {m["mode"]: m for m in surge["after"]["modes"]}["cycling"]
    assert cycling["duration_min"] == next(m for m in data["modes"] if m["mode"] == "cycling")["duration_min"]
    assert surge["verdict"]["decision"] in ("SWITCH", "STAY")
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
    trip = baseline(client, headers=headers).json()
    assert trip["preference"]["user_id"] == user_id
    url = f"/api/v1/trips/{trip['trip_id']}/selection"
    choice = {"selected_mode": trip["verdict"]["recommended_mode"]}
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


SPOKEN = {"car": "a car", "two_wheeler": "a two-wheeler", "cycling": "your bicycle", "bus": "the bus",
          "metro": "the metro", "shared_car": "a shared car"}


def assert_one_winner(client, trip_id, verdict):
    """Negotiation, explanation, voice and selection must all repeat the stored verdict."""
    trip, winner = f"/api/v1/trips/{trip_id}", verdict["recommended_mode"]
    talk = client.post(f"{trip}/negotiation").json()
    assert talk["verdict"] == verdict and talk["coordinator"]["winner"] == winner
    assert client.post(f"{trip}/explanation", json={}).json()["decision"] == verdict["decision"]
    script = client.post("/api/v1/voice/narrate", json={"trip_id": trip_id}).json()["script"]
    verb = {"RECOMMEND": "taking", "SWITCH": "switching to", "STAY": "sticking with"}[verdict["decision"]]
    assert f"I recommend {verb} {SPOKEN[winner]}." in script
    picked = client.post(f"{trip}/selection", json={"selected_mode": winner}).json()
    assert picked["recommended_mode"] == winner and picked["weights_changed"] is False


@pytest.mark.parametrize("current", TRACKED_MODES)
@pytest.mark.parametrize("raining", [False, True])
@pytest.mark.parametrize("places", [CHENNAI, COIMBATORE], ids=["chennai", "coimbatore"])
def test_every_endpoint_names_the_same_winner(client, world, places, raining, current):
    world.raining = raining
    data = baseline(client, places, current_mode=current).json()
    assert data["verdict"]["scenario"] == "baseline"
    assert_one_winner(client, data["trip_id"], data["verdict"])
    surge = client.post(f"/api/v1/trips/{data['trip_id']}/condition-change").json()
    assert surge["verdict"]["scenario"] == "surge"
    assert_one_winner(client, data["trip_id"], surge["verdict"])


def test_unusable_current_mode_gets_a_recommendation_instead_of_a_dead_end(client):
    data = baseline(client, COIMBATORE, current_mode="metro").json()
    trip = f"/api/v1/trips/{data['trip_id']}"
    verdict = client.post(f"{trip}/condition-change").json()["verdict"]
    assert verdict["decision"] == "RECOMMEND" and verdict["recommended_mode"] != "metro"
    assert client.post(f"{trip}/selection", json={"selected_mode": "cycling"}).status_code == 200


@pytest.mark.parametrize("places", [CHENNAI, COIMBATORE], ids=["chennai", "coimbatore"])
def test_every_option_is_door_to_door(client, places):
    data = baseline(client, places).json()
    for m in (m for m in data["modes"] if m["available"]):
        kinds = [leg["kind"] for leg in m["legs"]]
        road = ["wait", "ride", "park"] if m["mode"] == "shared_car" else ["ride", "park"]
        assert kinds == (["walk", "wait", "ride", "walk"] if m["mode"] in ("bus", "metro") else road)
    raw = {m["mode"]: m for m in data["raw_modes"]}
    assert raw["bus"]["duration_min"] == pytest.approx(sum(leg["minutes"] for leg in raw["bus"]["legs"]))


def test_surge_slows_the_car_ride_but_not_the_parking(client):
    data = baseline(client).json()
    after = client.post(f"/api/v1/trips/{data['trip_id']}/condition-change").json()["after"]["modes"]
    minutes = lambda modes: {leg["kind"]: leg["minutes"] for m in modes if m["mode"] == "car" for leg in m["legs"]}  # noqa: E731
    before, surged = minutes(data["modes"]), minutes(after)
    assert surged == {"ride": pytest.approx(before["ride"] * 1.5), "park": before["park"]}


def test_a_ruled_out_mode_is_never_recommended_but_can_still_be_chosen(client):
    data = baseline(client, aqi=320, current_mode="cycling").json()
    trip = f"/api/v1/trips/{data['trip_id']}"
    assert data["verdict"]["blocked"] == {"cycling": "severe air pollution"}
    assert data["verdict"]["recommended_mode"] != "cycling"
    surge = client.post(f"{trip}/condition-change").json()["verdict"]
    assert surge["decision"] == "RECOMMEND" and surge["recommended_mode"] != "cycling"
    talk = client.post(f"{trip}/negotiation").json()
    assert all(a["mode_advocated"] != "cycling" for a in talk["round_1"])
    assert "Cycling is ruled out" in " ".join(client.post(f"{trip}/explanation", json={}).json()["limitations"])
    script = client.post("/api/v1/voice/narrate", json={"trip_id": data["trip_id"]}).json()["script"]
    assert "ruled out cycling because of severe air pollution" in script
    chosen = client.post(f"{trip}/selection", json={"selected_mode": "cycling"}).json()
    assert chosen["weights_changed"] is False


def modes_of(payload):
    return {m["mode"]: m for m in payload}


def test_surge_slows_every_mode_that_shares_the_road(client):
    data = baseline(client).json()
    surge = client.post(f"/api/v1/trips/{data['trip_id']}/condition-change").json()
    before, after = modes_of(data["modes"]), modes_of(surge["after"]["modes"])
    for name in ("car", "two_wheeler", "bus"):
        assert after[name]["duration_min"] > before[name]["duration_min"]
    for name in ("cycling", "metro"):
        assert after[name]["duration_min"] == before[name]["duration_min"]
    assert surge["surge_factors"] == {"car": 1.5, "two_wheeler": 1.3, "bus": 1.5}


def test_shared_car_is_a_separate_option_that_leaves_the_car_alone(client):
    willing = modes_of(baseline(client, COIMBATORE).json()["modes"])
    solo = modes_of(baseline(client, COIMBATORE, willing_to_carpool=False).json()["modes"])
    assert "shared_car" in willing and "shared_car" not in solo
    assert willing["car"] == solo["car"]
    assert willing["shared_car"]["estimated_cost_inr"] < willing["car"]["estimated_cost_inr"]
    assert "shared_car" not in modes_of(baseline(client, CHENNAI).json()["modes"])  # nobody to share with


def test_history_records_the_figures_in_force(client):
    _, headers = signup(client)
    data = baseline(client, COIMBATORE, headers=headers).json()
    trip = f"/api/v1/trips/{data['trip_id']}"
    after = modes_of(client.post(f"{trip}/condition-change", headers=headers).json()["after"]["modes"])

    def pick(mode):
        assert client.post(f"{trip}/selection", json={"selected_mode": mode}, headers=headers).status_code == 200
        return client.get("/api/v1/users/me/history", headers=headers).json()

    [solo] = pick("car")
    car = after["car"]
    assert (solo["duration_min"], solo["carbon_g"]) == (car["duration_min"], car["estimated_carbon_g"])
    assert solo["cooperation_used"] is False and solo["carbon_saved_vs_car_g"] == 0
    [shared] = pick("shared_car")
    assert shared["carbon_saved_vs_car_g"] > 0
    assert shared["cooperation_used"] is False  # choosing it is not the same as a driver accepting


def test_each_trip_teaches_once_and_changing_your_mind_replaces_it(client):
    def run(picks):
        _, headers = signup(client)
        data = baseline(client, COIMBATORE, headers=headers).json()
        best = data["verdict"]["recommended_mode"]
        others = [m for m in data["scores"] if m != best]
        names = {"best": best, "first": others[0], "second": others[1]}
        for pick in picks:
            url = f"/api/v1/trips/{data['trip_id']}/selection"
            result = client.post(url, json={"selected_mode": names[pick]}, headers=headers)
        return result.json()["preference"]

    direct, wandering = run(["second"]), run(["first", "second", "first", "second"])
    assert direct["trip_count"] == wandering["trip_count"] == 1
    for key in ("w_time", "w_cost", "w_carbon"):
        assert direct[key] == pytest.approx(wandering[key])
    withdrawn = run(["first", "best"])
    assert withdrawn["trip_count"] == 0 and withdrawn["w_time"] == pytest.approx(0.45)


def test_a_stated_priority_applies_even_after_the_first_call(client):
    assert baseline(client).json()["weights_used"]["time"] == 0.45
    assert baseline(client, stated_priority="carbon").json()["weights_used"]["carbon"] == 0.7
    assert baseline(client).json()["weights_used"]["time"] == 0.45


def test_a_stored_trip_can_be_reloaded_by_its_owner(client):
    _, headers = signup(client)
    data = baseline(client, headers=headers).json()
    url = f"/api/v1/trips/{data['trip_id']}"
    first = client.get(url, headers=headers).json()
    assert first["surge"] is None and first["baseline"]["verdict"] == data["verdict"]
    surge = client.post(f"{url}/condition-change", headers=headers).json()
    again = client.get(url, headers=headers).json()
    assert again["surge"] == surge and again["baseline"]["adjustments"] == data["adjustments"]
    assert client.get(url).status_code == 403  # the client's own anonymous token


def test_only_the_owner_can_touch_a_trip(client):
    data = baseline(client).json()
    trip_id = data["trip_id"]
    stranger = client.post("/api/v1/auth/anonymous").json()
    calls = [("get", f"/api/v1/trips/{trip_id}", None),
             ("post", f"/api/v1/trips/{trip_id}/condition-change", None),
             ("post", f"/api/v1/trips/{trip_id}/negotiation", None),
             ("post", f"/api/v1/trips/{trip_id}/cooperation", None),
             ("post", f"/api/v1/trips/{trip_id}/explanation", {}),
             ("post", f"/api/v1/trips/{trip_id}/selection", {"selected_mode": "car"}),
             ("post", "/api/v1/voice/narrate", {"trip_id": trip_id})]
    for method, url, body in calls:
        extra = {} if body is None else {"json": body}
        theirs = client.request(method, url, headers={"Authorization": f"Bearer {stranger['access_token']}"}, **extra)
        assert theirs.status_code == 403, url
        assert client.request(method, url, headers={"Authorization": ""}, **extra).status_code == 401, url
        assert client.request(method, url, **extra).status_code == 200, url
    for url in ("/api/v1/voice/interpret", "/api/v1/speech/narrate", "/api/v1/trips/baseline"):
        assert client.post(url, json={}, headers={"Authorization": "Bearer forged"}).status_code == 401, url


def test_repeated_sign_ins_are_limited(client, monkeypatch):
    from app.services import limits

    limited = dataclasses.replace(limits.get_settings(), rate_limit_auth_per_min=3)
    monkeypatch.setattr(limits, "get_settings", lambda: limited)
    limits.reset()
    body = {"identifier": "nobody@x.com", "password": "password123"}
    codes = [client.post("/api/v1/auth/login", json=body).status_code for _ in range(5)]
    assert codes == [401, 401, 401, 429, 429]
    limits.reset()


@pytest.mark.parametrize("body", [
    '"custom_weights": {"time": NaN, "cost": 1, "carbon": 1}',
    '"custom_weights": {"time": Infinity, "cost": 1, "carbon": 1}',
    '"aqi": NaN',
])
def test_non_finite_numbers_are_refused(client, body):
    places = ", ".join(f'"{k}": {v}' for k, v in CHENNAI.items())
    response = client.post("/api/v1/trips/baseline", content=f"{{{places}, {body}}}",
                           headers={"content-type": "application/json"})
    assert response.status_code in (400, 422)


def test_validation_errors_do_not_echo_the_input(client):
    response = client.post("/api/v1/auth/signup", json={"identifier": "a@b.com", "password": "s3cr3t", "name": "A"})
    assert response.status_code == 422 and "s3cr3t" not in response.text
