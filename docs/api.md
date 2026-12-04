# 🔌 API

[← Documentation](README.md)

Base path `/api/v1`. JSON unless stated. The running server publishes the full OpenAPI schema at `/docs`.

**Auth:** `Authorization: Bearer <token>`. Marked below as *token* (account or anonymous), *account* or *none*.

**Jump to:** [System](#system) · [Accounts](#accounts) · [Trips](#trips) · [Rides](#rides) ·
[Speech and voice](#speech-and-voice) · [Errors](#errors)

### First call

```bash
curl -X POST http://localhost:8000/api/v1/auth/anonymous      # copy access_token
curl -X POST http://localhost:8000/api/v1/trips/baseline \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"origin_lat":10.9955,"origin_lon":76.9605,"dest_lat":11.007,"dest_lon":76.9735}'
```

Without a Google key this works only for these demo coordinates, with `DEMO_MODE=1`.

## System

| Method | Path | Auth | Response |
|---|---|---|---|
| GET | `/health` | none | `{status, environment}` |
| GET | `/ready` | none | `{status}`; `503` when the database or reference data is missing |
| GET | `/meta` | none | `{demo_mode, cities[], default_city, demo_trip, voice_input, server_speech, sign_in_providers[]}` |
| GET | `/places/search?q=&lat=&lon=` | token | → up to 5 `{label, lat, lon}` |
| GET | `/places/reverse?lat=&lon=` | token | → `{label, lat, lon}` |

## Accounts

| Method | Path | Auth | Body → response |
|---|---|---|---|
| POST | `/auth/anonymous` | none | → `{access_token, token_type, user_id}` |
| POST | `/auth/signup` | none | `{identifier, password, name?, first_name?, last_name?, phone_code?, phone_number?, location?, personality_tag?}` → token |
| POST | `/auth/login` | none | `{identifier, password}` → token |
| GET | `/auth/oauth/{google\|github}` | none | browser visit; redirects to the provider |
| GET | `/auth/oauth/{provider}/callback` | none | the provider returns here; redirects to the web app's `/login` |
| POST | `/auth/oauth/session` | cookie | → token, once the callback has succeeded |
| GET | `/users/me` | account | → `{user, impact}` |
| PUT | `/users/me` | account | any of `name, first_name, last_name, phone_code, phone, location, personality_tag, preferred_modes, avatar_base64` → `{user, impact}` |
| GET | `/users/me/history` | account | → latest 20 journeys |
| GET | `/users/me/impact` | account | → totals and a 7-day trajectory |
| GET | `/users/me/preference` | account | → weights, `trip_count`, `has_learned` |
| DELETE | `/users/me` | account | → `204`; removes everything the account owns |

`identifier` is an email address or phone number. Passwords are 8–72 characters. Sign-up needs `name` or
`first_name`. `phone_number` is an optional contact number for an account registered by email. In a profile update,
an empty `phone` removes the number; an account without an email cannot change or remove it.
The user object is `{id, email, phone, name, first_name, last_name, phone_code, location, personality_tag,
preferred_modes, avatar_url, created_at}`.
Token response: `{access_token, token_type, user}`.

## Trips

Modes: `car`, `two_wheeler`, `cycling`, `bus`, `metro`, and `shared_car` when an offered car covers the whole journey.

| Method | Path | Auth |
|---|---|---|
| POST | `/trips/baseline` | token |
| GET | `/trips/{trip_id}` | token |
| POST | `/trips/{trip_id}/selection` | token |
| POST | `/trips/{trip_id}/condition-change` | token |
| POST | `/trips/{trip_id}/negotiation` | token |
| POST | `/trips/{trip_id}/explanation` | token |
| POST | `/trips/{trip_id}/cooperation` | token |

A trip belongs to whoever planned it; anyone else gets `403`.

### Baseline

```json
{
  "origin_lon": 76.9605, "origin_lat": 10.9955,
  "dest_lon": 76.9735, "dest_lat": 11.007,
  "current_mode": "car",
  "stated_priority": "balanced",
  "custom_weights": {"time": 45, "cost": 30, "carbon": 25},
  "aqi": 120,
  "willing_to_carpool": true,
  "departs_at": "2030-01-01T09:00:00+05:30"
}
```

The four coordinates are required. `departs_at` defaults to now. The trip belongs to the token's subject.

Response: `trip_id, city{id, name, currency, covers_trip, rates_effective_from, rates_source}, departs_at, current_mode, verdict, modes[], raw_modes[], scores{}, assessments[], excluded{}, adjustments, weather, aqi,
preference, weights_used`. Each mode has `distance_km, duration_min, estimated_cost_inr, estimated_carbon_g, available,
routing_source, routing_disclosure, route_geometry, stops, traffic_segments, legs[]`. `duration_min` is door to door;
each leg is `{kind: walk|wait|ride|park, minutes, distance_km}`. Each score is
`{mode, time_units, cost_units, carbon_units, exposure_units, penalty}`; lower `penalty` is better. Each assessment
is `{agent, advocates, values{}, blocks{}}`, with agents `speed, cost, carbon, conditions`.

### Other trip bodies

| Endpoint | Request | Response |
|---|---|---|
| selection | `{selected_mode, origin_name?, destination_name?}` | `trip_id, selected_mode, recommended_mode, weights_changed, preference` |
| condition-change | – | `trip_id, before, after, verdict, traffic_disclosure, surge_factors` |
| `GET /trips/{trip_id}` | – | `{baseline, surge, selected_mode}`, shaped like the two responses above |
| negotiation | – | `trip_id, round_1[], round_2[], coordinator{winner, summary, provider}, verdict` |
| explanation | `{objection_category?, objection_text?}` | `summary, reason, decision, limitations[], confidence_note, provider` |
| cooperation | – | `candidates[]` (up to 5), `can_request`, `note` |

### Verdict

Each scenario (`baseline`, then `surge` once applied) has one verdict. Negotiation, explanation, spoken narration and
selection all use the one in force.

`{scenario, decision, current_mode, recommended_mode, top_mode, reason, blocked{}, deltas, gate_check}`

- `decision`: `RECOMMEND`, `SWITCH` or `STAY`. A surge on a trip whose current mode is unusable gives `RECOMMEND`.
- `recommended_mode`: the answer. On `STAY` it equals `current_mode`.
- `top_mode`: best score, which the switch gates may overrule.
- `deltas`, `gate_check`: set on `SWITCH` only.
- `blocked`: modes ruled out by conditions, with the cause. They are never recommended.

Objection categories: `why_switch, why_stay, what_changed, is_traffic_real, are_emissions_exact, why_this_mode,
unsupported_constraint`.

## Rides

All need an account.

| Method | Path | Body → response |
|---|---|---|
| POST | `/rides/offers` | `{mode: car\|two_wheeler, origin_lat, origin_lon, origin_name, dest_lat, dest_lon, destination_name, departs_at, window_min?, seats?}` → offer |
| GET | `/rides/offers/mine` | → your offers with their requests |
| DELETE | `/rides/offers/{id}` | → `204`; cancels the offer and its requests |
| POST | `/rides/requests` | `{offer_id, trip_id}` → `{id, status}`; the offer must fit your trip |
| GET | `/rides/requests/mine` | → your requests |
| POST | `/rides/requests/{id}/decision` | `{accept}` → `204`; driver only |
| DELETE | `/rides/requests/{id}` | → `204`; rider only |

`departs_at` carries a time zone. `contact{email, phone}` appears on both sides only once a request is accepted.

A match: `offer_id, driver_name, driver_mode, departs_at, cooperation_type (shared_ride|shared_first_leg),
compatibility_score, origin_name, destination_name, pickup, dropoff, pickup_gap_m, remaining_distance_m, seats_left,
estimated_user_cost_saving_inr, estimated_driver_cost_saving_inr, estimated_carbon_saved_g, request, is_demo`.

## Speech and voice

| Method | Path | Request → response |
|---|---|---|
| GET | `/speech/status` | → `{enabled, provider, voice_id}` |
| POST | `/speech/narrate` | `{text}` (≤1500) → `audio/mpeg` |
| POST | `/voice/transcribe` | multipart `file` (≤8 MB) → `{transcript}` |
| POST | `/voice/interpret` | `{transcript, device_lon?, device_lat?}` → `{transcript, origin, destination, destination_query, stated_priority, is_trip_request, clarification, intent_provider}` |
| POST | `/voice/narrate` | `{trip_id, destination_label?, spoken_priority?}` → `{script, speech_url, provider}` |
| GET | `/voice/speech/{clip_id}` | → `audio/mpeg`, available for 10 minutes |

`/speech/status` and clip downloads need no token; the others do.

## Errors

| Shape | When |
|---|---|
| `{error_code, message, request_id}` | Application errors |
| `{detail}` | Authentication errors |
| `{detail: [...]}` | `422` request validation |

| `error_code` | Status |
|---|---|
| `ValidationError` | 400 |
| `ForbiddenError` | 403 |
| `TripNotFoundError`, `RideNotFoundError`, `ClipNotFoundError` | 404 |
| `ConflictError` | 409 |
| `RateLimitedError` | 429 |
| `DecisionFailureError` | 500 |
| `RoutingUnavailableError`, `SpeechProviderFailureError`, `VoiceProviderFailureError` | 502 |
| `SpeechUnavailableError`, `ReferenceDataError` | 503 |

## Changing the API

Update `schemas.py`, `frontend/src/api/types.ts`, `mobile/src/api/types.ts` and this page together. Breaking
changes belong under a new version prefix.
