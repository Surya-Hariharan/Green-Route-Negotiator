"""The schema, ride sharing between accounts, demo mode, and production safeguards."""

import itertools
import random
import uuid
from datetime import UTC, datetime, timedelta

from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from sqlalchemy import func, select

from app import manage, seeds
from app.db import reference, users
from app.db.session import engine, session
from app.db.tables import AccountRow, Base, LessonRow, RateCardRow, RideRequestRow, SelectionRow, TripRow, UserRow
from tests.conftest import CHENNAI, COIMBATORE
from tests.test_api import baseline, modes_of, signup


def test_migrations_build_exactly_the_declared_schema(client):
    with engine().connect() as connection:
        context = MigrationContext.configure(connection, opts={"compare_type": True})
        assert compare_metadata(context, Base.metadata) == []


def test_setup_can_be_repeated(client):
    def cards():
        with session() as s:
            return s.scalar(select(func.count()).select_from(RateCardRow))

    before = cards()
    manage.setup()
    assert cards() == before == len(seeds.load("reference")["cities"])


def test_a_trip_uses_the_figures_of_its_city(client):
    here = baseline(client, COIMBATORE).json()["city"]
    assert (here["id"], here["covers_trip"]) == ("coimbatore", True) and here["rates_source"]
    assert baseline(client, CHENNAI).json()["city"]["id"] == "chennai"
    nowhere = {"origin_lon": 72.87, "origin_lat": 19.07, "dest_lon": 72.89, "dest_lat": 19.09}
    far = baseline(client, nowhere).json()["city"]
    assert (far["id"], far["covers_trip"]) == ("coimbatore", False)


# --- ride sharing ------------------------------------------------------------------------------

_BASE = random.uniform(0, 2)  # differs between runs, which may share a PostgreSQL database
_SPOTS = itertools.count()


def place():
    """A fresh spot each time, kilometres from every other, so offers cannot match another test's trip."""
    offset = _BASE + next(_SPOTS) * 0.05
    return {"origin_lon": 76.0 + offset, "origin_lat": 10.2 + offset,
            "dest_lon": 76.03 + offset, "dest_lat": 10.2 + offset}


def offer(client, headers, trip, **changes):
    body = {**trip, "origin_name": "Start", "destination_name": "End", "mode": "car", "seats": 1,
            "departs_at": (datetime.now(UTC) + timedelta(minutes=10)).isoformat(), **changes}
    return client.post("/api/v1/rides/offers", json=body, headers=headers)


def test_a_ride_is_offered_requested_and_accepted(client):
    trip = place()
    driver_id, driver = signup(client, "Dina Driver")
    _, rider = signup(client, "Ravi Rider")
    published = offer(client, driver, trip)
    assert published.status_code == 201, published.text

    planned = baseline(client, trip, headers=rider).json()
    assert "shared_car" in modes_of(planned["modes"])
    url = f"/api/v1/trips/{planned['trip_id']}"
    found = client.post(f"{url}/cooperation", headers=rider).json()
    [match] = found["candidates"]
    assert found["can_request"] and match["driver_name"] == "Dina" and match["cooperation_type"] == "shared_ride"
    assert "@" not in str(found), "contact details must not appear before acceptance"
    assert match["pickup"] == [round(trip["origin_lon"], 3), round(trip["origin_lat"], 3)]

    ask = {"offer_id": match["offer_id"], "trip_id": planned["trip_id"]}
    request = client.post("/api/v1/rides/requests", json=ask, headers=rider)
    assert request.status_code == 201
    assert client.post("/api/v1/rides/requests", json=ask, headers=rider).status_code == 409
    decision = f"/api/v1/rides/requests/{request.json()['id']}/decision"
    assert client.post(decision, json={"accept": True}, headers=rider).status_code == 403

    [mine] = client.get("/api/v1/rides/offers/mine", headers=driver).json()
    assert mine["requests"][0]["rider_name"] == "Ravi" and mine["requests"][0]["contact"] is None
    assert client.post(decision, json={"accept": True}, headers=driver).status_code == 204
    [outgoing] = client.get("/api/v1/rides/requests/mine", headers=rider).json()
    assert outgoing["status"] == "accepted" and outgoing["contact"]["email"].endswith("@x.com")
    [mine] = client.get("/api/v1/rides/offers/mine", headers=driver).json()
    assert mine["seats_left"] == 0 and mine["requests"][0]["contact"]["email"]

    client.post(f"{url}/selection", json={"selected_mode": "shared_car"}, headers=rider)
    [journey] = client.get("/api/v1/users/me/history", headers=rider).json()
    assert journey["cooperation_used"] is True
    assert client.get("/api/v1/users/me/impact", headers=rider).json()["vehicle_trips_prevented"] == 1

    _, late = signup(client, "Lena Late")
    other = baseline(client, trip, headers=late).json()
    assert "shared_car" not in modes_of(other["modes"])  # the only seat is taken
    refused = client.post("/api/v1/rides/requests", headers=late,
                          json={"offer_id": match["offer_id"], "trip_id": other["trip_id"]})
    assert refused.status_code == 409

    assert client.delete(f"/api/v1/rides/offers/{match['offer_id']}", headers=rider).status_code == 403
    assert client.delete(f"/api/v1/rides/offers/{match['offer_id']}", headers=driver).status_code == 204
    assert client.get("/api/v1/rides/requests/mine", headers=rider).json()[0]["status"] == "cancelled"
    assert driver_id.startswith("usr_")


def test_rides_need_an_account_and_sensible_details(client):
    trip = place()
    _, driver = signup(client)
    assert offer(client, {}, trip).status_code == 401  # the anonymous token
    past = (datetime.now(UTC) - timedelta(hours=2)).isoformat()
    assert offer(client, driver, trip, departs_at=past).status_code == 400
    assert offer(client, driver, trip, departs_at="2030-01-01T10:00:00").status_code == 422  # no time zone
    assert offer(client, driver, trip, mode="two_wheeler", seats=2).status_code == 400
    assert offer(client, driver, trip, seats=9).status_code == 422
    offer(client, driver, trip)
    anonymous = baseline(client, trip).json()
    found = client.post(f"/api/v1/trips/{anonymous['trip_id']}/cooperation").json()
    assert found["candidates"] and found["can_request"] is False


def test_a_request_must_fit_the_riders_own_trip(client):
    _, driver = signup(client)
    _, rider = signup(client)
    offer_id = offer(client, driver, place()).json()["id"]
    elsewhere = baseline(client, place(), headers=rider).json()
    body = {"offer_id": offer_id, "trip_id": elsewhere["trip_id"]}
    assert client.post("/api/v1/rides/requests", json=body, headers=rider).status_code == 409
    assert client.post("/api/v1/rides/requests", json=body, headers=driver).status_code == 403


# --- accounts ----------------------------------------------------------------------------------

def test_passwords_are_stored_as_slow_salted_hashes(client):
    user_id, _ = signup(client)
    with session() as s:
        stored = s.get(AccountRow, user_id).password_hash
    algorithm, iterations, salt, digest = stored.split("$")
    assert algorithm == "pbkdf2_sha256" and int(iterations) >= 600_000 and len(salt) == 32
    assert "password123" not in stored and not users.password_matches("password123", "!")


def test_deleting_an_account_takes_everything_with_it(client):
    user_id, headers = signup(client)
    data = baseline(client, COIMBATORE, headers=headers).json()
    trip_id = data["trip_id"]
    other = next(m for m in data["scores"] if m != data["verdict"]["recommended_mode"])
    client.post(f"/api/v1/trips/{trip_id}/selection", json={"selected_mode": other}, headers=headers)
    offer(client, headers, place())
    assert client.delete("/api/v1/users/me", headers=headers).status_code == 204
    assert client.get("/api/v1/users/me", headers=headers).status_code == 401
    with session() as s:
        assert s.get(UserRow, user_id) is None and s.get(TripRow, trip_id) is None
        assert s.get(SelectionRow, trip_id) is None and s.get(LessonRow, trip_id) is None
        assert not s.scalars(select(RideRequestRow).where(RideRequestRow.rider_id == user_id)).all()


def test_idle_anonymous_devices_are_purged_but_recent_ones_stay(client):
    token = client.post("/api/v1/auth/anonymous").json()
    headers = {"Authorization": f"Bearer {token['access_token']}"}
    trip_id = baseline(client, COIMBATORE, headers=headers).json()["trip_id"]
    users.purge_anonymous(30)
    assert client.get(f"/api/v1/trips/{trip_id}", headers=headers).status_code == 200
    long_ago = datetime.now(UTC) - timedelta(days=100)
    with session() as s:
        s.get(UserRow, token["user_id"]).created_at = long_ago
        s.get(TripRow, trip_id).updated_at = long_ago
        s.commit()
    assert users.purge_anonymous(30) >= 1
    assert client.get(f"/api/v1/trips/{trip_id}", headers=headers).status_code == 404


# --- demo mode and production ------------------------------------------------------------------

def test_without_demo_mode_nothing_is_invented(client, world, configure):
    assert client.get("/api/v1/meta").json()["demo_trip"]
    configure(DEMO_MODE="0")
    meta = client.get("/api/v1/meta").json()
    assert meta["demo_mode"] is False and meta["demo_trip"] is None and meta["cities"]
    assert reference.stations() == {}
    data = baseline(client, COIMBATORE).json()
    modes = modes_of(data["modes"])
    assert modes["bus"]["available"] is False and modes["metro"]["available"] is False
    assert "shared_car" not in modes
    assert client.post(f"/api/v1/trips/{data['trip_id']}/cooperation").json()["candidates"] == []
    world.routing_down = True
    demo = seeds.load("demo")["trip"]
    recorded = {"origin_lon": demo["origin"]["lon"], "origin_lat": demo["origin"]["lat"],
                "dest_lon": demo["destination"]["lon"], "dest_lat": demo["destination"]["lat"]}
    assert baseline(client, recorded).status_code == 502
    configure(DEMO_MODE="1")
    assert modes_of(baseline(client, recorded).json()["modes"])["car"]["routing_source"] == "demo-route"


def test_an_unfit_production_configuration_is_named(configure):
    bad = configure(GREENROUTE_ENV="production", JWT_SECRET="short", DEMO_MODE="1", GOOGLE_MAPS_API_KEY="",
                    CORS_ALLOW_ORIGINS="*", DATABASE_URL="sqlite:///x.db")
    assert len(bad.problems()) == 5 and bad.auto_migrate is True  # AUTO_MIGRATE is set explicitly in tests
    good = configure(JWT_SECRET="s" * 40, DEMO_MODE="0", GOOGLE_MAPS_API_KEY="k",
                     CORS_ALLOW_ORIGINS="https://app.example.com", DATABASE_URL="postgres://u:p@db/x")
    assert good.problems() == [] and good.database_url == "postgresql+psycopg://u:p@db/x"
    assert manage.main(["check"]) == 0


def test_readiness_and_place_search(client, world):
    assert client.get("/api/v1/ready").json() == {"status": "ready"}
    world.places = [{"display_name": "Race Course, Coimbatore", "lat": "11.0", "lon": "76.97"}]
    found = client.get("/api/v1/places/search", params={"q": f"race {uuid.uuid4().hex[:6]}"}).json()
    assert found == [{"label": "Race Course, Coimbatore", "lat": 11.0, "lon": 76.97}]
    assert client.get("/api/v1/places/search", params={"q": "x"}).status_code == 422
    assert client.get("/api/v1/places/search", params={"q": "race"}, headers={"Authorization": ""}).status_code == 401
