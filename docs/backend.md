# Backend

FastAPI on Python, SQLAlchemy over SQLite.

## Layers

| Layer | May use | Responsibility |
|---|---|---|
| `routers/` | services, db, auth, schemas | Parse the request, check ownership, return a response model |
| `services/` | core, db, schemas | Orchestrate a use case; talk to providers |
| `core/` | `core` only | Rules and math, no I/O |

| Service | Responsibility |
|---|---|
| `trips.py` | Baseline, condition change, selection, explanation facts, negotiation |
| `routing.py` | Google Routes, cached demo fallback, simulated bus and metro |
| `llm.py` | Groq calls, prompts and deterministic fallbacks |
| `cooperation.py` | Carpool and relay matching |
| `voice.py` | Intent, geocoding, narration script, audio clips |
| `external.py` | Shared HTTP client, weather, speech synthesis and transcription |

## Business rules

### Factors

| Mode | gCO₂/km | ₹/km | Basis |
|---|---|---|---|
| Car | 158.2 | 6.994 | CAFE Stage II ~113 g × 1.4 real-world gap; petrol ₹102.12/L at 2,310 g CO₂/L |
| Two-wheeler | 45.8 | 2.025 | ICCT FY2020-21 38.2 g × 1.2 |
| Cycling | 0 | 0 | Tailpipe only |
| Bus | 25 | 1.50 | ICCT 2024 well-to-wheel over 40 passengers; fare assumed |
| Metro | 15 | 2.50 | Electrified rail proxy; fare assumed |

### Agent adjustments

| Agent | Adjustment |
|---|---|
| Speed | Access time: car +4 min, two-wheeler +1.5, cycling +0.5 |
| Cost | Ownership share: car +60%, two-wheeler +35%, cycling +₹1 |
| Carbon | When AQI > 50: `carbon × factor × coefficient` (car 0.15, two-wheeler 0.8, cycling 1.3); factor `(AQI−50)/200`, max 1.5 |
| Weather | In rain: two-wheeler +15 min, cycling +10 |

Proposals are summed per mode and channel, then capped at the larger of 60% of the base value or 5 min / ₹3 / 50 g.

### Scoring and learning

- Each metric is normalized `(max − x) / (max − min)`; all equal scores 1.0.
- `utility = w_time·T + w_cost·C + w_carbon·E`. Default weights 0.45 / 0.30 / 0.25.
- Presets: speed .70/.20/.10, cost .20/.70/.10, carbon .10/.20/.70.
- Learning: `w = max(0.01, w + 0.05 × (chosen − recommended))`, renormalized. Re-confirming the same mode does nothing.

### Verdicts

`core/coordinator.py` is the only code that picks a winner. The baseline recommends the highest utility. A changed
scenario applies the switch rule below. Each result is stored on the trip as an `Evaluation` (figures plus verdict), and
everything downstream reads it.

### Surge and switching

Car duration × 1.5. Switch only if utility gain ≥ 0.15 **and** (≥ 5 min, ≥ ₹15 or ≥ 100 g CO₂ saved). Ties within
0.01 go to lower carbon.

### Carpool

A trip with a compatible commuter (score ≥ 0.2 and a workable match type) gets a car discount of ₹3 and 113 g per km.

## Guardrails

`core/guardrails.py` rejects narration that names another winner, changes the decision, argues for a mode the data does
not support, or contains a number that is not in the facts. The deterministic template is used instead.

## Failure behaviour

| Failure | Result |
|---|---|
| Google routing | Cached route for the demo trip; otherwise that mode is unavailable |
| All modes unavailable | `502 RoutingUnavailableError` |
| Weather | Ignored |
| Language model (8 s per call, 15 s per negotiation, no retries) | Template |
| Speech synthesis | `503`/`502` on web; the mobile flow returns a script for the device voice |
| Transcription | `502` |
