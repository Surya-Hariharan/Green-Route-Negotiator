# API

Base path `/api/v1`. JSON unless stated. The running server publishes the full OpenAPI schema at `/docs`.

**Auth:** `Authorization: Bearer <token>`. Marked below as *required*, *optional* or *none*.

## Health

| Method | Path | Auth | Response |
|---|---|---|---|
| GET | `/health` | none | `{status, environment}` |

## Accounts

| Method | Path | Auth | Body → response |
|---|---|---|---|
| POST | `/auth/signup` | none | `{identifier, password, name, location?, personality_tag?}` → token |
| POST | `/auth/login` | none | `{identifier, password}` → token |
| GET | `/users/me` | required | → `{user, impact}` |
| PUT | `/users/me` | required | any of `name, location, personality_tag, preferred_modes, avatar_base64` → `{user, impact}` |
| GET | `/users/me/history` | required | → latest 20 journeys |
| GET | `/users/me/impact` | required | → totals and a 7-day trajectory |
| GET | `/users/me/preference` | required | → weights, `trip_count`, `has_learned` |

`identifier` is an email address or phone number. Passwords are 8–72 characters.
Token response: `{access_token, token_type, user}`.

## Trips

Modes: `car`, `two_wheeler`, `cycling`, `bus`, `metro`, and `shared_car` when a commuter matches.

| Method | Path | Auth |
|---|---|---|
| POST | `/trips/baseline` | optional |
| GET | `/trips/{trip_id}` | optional; required for an account's trip |
| POST | `/trips/{trip_id}/selection` | optional; required for an account's trip |
| POST | `/trips/{trip_id}/condition-change` | none |
| POST | `/trips/{trip_id}/negotiation` | none |
| POST | `/trips/{trip_id}/explanation` | none |
| POST | `/trips/{trip_id}/cooperation?departure_hour=8.5` | none |

### Baseline

```json
{
  "origin_lon": 76.9605, "origin_lat": 10.9955,
  "dest_lon": 76.9735, "dest_lat": 11.007,
  "user_id": "anon_abc123",
  "current_mode": "car",
  "stated_priority": "balanced",
  "custom_weights": {"time": 45, "cost": 30, "carbon": 25},
  "aqi": 120,
  "willing_to_carpool": true
}
```

The first five fields are required. With a token, the account id replaces `user_id`; without one, ids beginning `usr_`
are refused.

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

All are unauthenticated.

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
| `DecisionFailureError` | 500 |
| `RoutingUnavailableError`, `SpeechProviderFailureError`, `VoiceProviderFailureError` | 502 |
| `SpeechUnavailableError` | 503 |

## Changing the API

Update `schemas.py`, `frontend/src/api/types.ts`, `mobile/src/api/types.ts`, the tests and this page together. Breaking
changes belong under a new version prefix.
