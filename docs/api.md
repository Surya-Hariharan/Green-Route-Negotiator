# API

Base path `/api/v1`. JSON unless stated. The running server publishes the full OpenAPI schema at `/docs`.

**Auth:** `Authorization: Bearer <token>`. Marked below as *token* (account or anonymous), *account* or *none*.

## Health

| Method | Path | Auth | Response |
|---|---|---|---|
| GET | `/health` | none | `{status, environment}` |

## Accounts

| Method | Path | Auth | Body → response |
|---|---|---|---|
| POST | `/auth/anonymous` | none | → `{access_token, token_type, user_id}` |
| POST | `/auth/signup` | none | `{identifier, password, name, location?, personality_tag?}` → token |
| POST | `/auth/login` | none | `{identifier, password}` → token |
| GET | `/users/me` | account | → `{user, impact}` |
| PUT | `/users/me` | account | any of `name, location, personality_tag, preferred_modes, avatar_base64` → `{user, impact}` |
| GET | `/users/me/history` | account | → latest 20 journeys |
| GET | `/users/me/impact` | account | → totals and a 7-day trajectory |
| GET | `/users/me/preference` | account | → weights, `trip_count`, `has_learned` |

`identifier` is an email address or phone number. Passwords are 8–72 characters.
Token response: `{access_token, token_type, user}`.

## Trips

Modes: `car`, `two_wheeler`, `cycling`, `bus`, `metro`, and `shared_car` when a commuter matches.

| Method | Path | Auth |
|---|---|---|
| POST | `/trips/baseline` | token |
| GET | `/trips/{trip_id}` | token |
| POST | `/trips/{trip_id}/selection` | token |
| POST | `/trips/{trip_id}/condition-change` | token |
| POST | `/trips/{trip_id}/negotiation` | token |
| POST | `/trips/{trip_id}/explanation` | token |
| POST | `/trips/{trip_id}/cooperation?departure_hour=8.5` | token |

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
  "willing_to_carpool": true
}
```

The four coordinates are required. The trip belongs to the token's subject.

Response: `trip_id, current_mode, verdict, modes[], raw_modes[], scores{}, assessments[], excluded{}, adjustments, weather, aqi,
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
| cooperation | – | `candidates[]` (up to 3), `negotiation` |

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
| `TripNotFoundError`, `ClipNotFoundError` | 404 |
| `RateLimitedError` | 429 |
| `DecisionFailureError` | 500 |
| `RoutingUnavailableError`, `SpeechProviderFailureError`, `VoiceProviderFailureError` | 502 |
| `SpeechUnavailableError` | 503 |

## Changing the API

Update `schemas.py`, `frontend/src/api/types.ts`, `mobile/src/api/types.ts`, the tests and this page together. Breaking
changes belong under a new version prefix.
