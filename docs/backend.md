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
| `limits.py` | Per-address rate limits |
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

### Agents

Four specialists in `core/agents/` apply fixed rules; no language model is involved. Each returns an assessment: its
figure per mode, the mode it advocates, and any modes it rules out.

| Agent | Judges | Adjusts | Rules out |
|---|---|---|---|
| Speed | Door-to-door time | – | – |
| Cost | Money spent | Car +60%, two-wheeler +35%, cycling +₹1 | – |
| Carbon | Emissions | – | – |
| Conditions | Rain and air exposure | In rain: two-wheeler +15 min, cycling +10 | See below |

Adjustments are summed per mode and channel, then capped at the larger of 60% of the base value or 5 min / ₹3 / 50 g.

**Air exposure** (AQI above 50) adds to the score, without changing any figure and regardless of the user's weights:
`min(1.5, factor × weighted minutes / 30)`, with factor `(AQI−50)/200`, max 1.5. Minutes are weighted by activity:
cycling 1.3, walking 1.0, two-wheeler and waiting 0.8, bus 0.3, car and metro 0.15, parking 0.

**Ruled out:** cycling in heavy rain (≥ 7.6 mm) or at AQI ≥ 300; cycling and two-wheeler in a thunderstorm. A ruled-out
mode is never recommended or advocated. The user may still choose it, which does not change their weights.

All thresholds and coefficients are uncalibrated assumptions.

### Door-to-door options

Every mode is a list of legs, and its duration is their sum (`core/options.py`).

| Mode | Legs | Assumed values |
|---|---|---|
| Car, two-wheeler, cycling | ride, park | Parking 4, 1.5 and 0.5 min |
| Bus, metro | walk, wait, ride, walk | Walking 4.8 km/h over 1.3 × the straight line; wait 7 and 5 min |

Where no station list covers the area, bus assumes a 0.4 km walk at each end. The ride covers the transit path at the
road route's pace (bus × 1.5, metro × 0.8).

### Scoring and learning

- `score = w_time·(min / 10) + w_cost·(₹ / 20) + w_carbon·(g CO₂ / 200) + exposure`. **Lower is better.** Default weights
  0.45 / 0.30 / 0.25. The reference values are uncalibrated starting points.
- The scales are fixed, so an option's score does not depend on which other options exist.
- Presets: speed .70/.20/.10, cost .20/.70/.10, carbon .10/.20/.70.
- Weights for a trip: custom weights, else its stated priority, else learned weights (balanced before any lesson).
- Learning: `w = max(0.01, w + 0.05 × a)`, renormalized, where `a` is how many units better the chosen mode is than the
  recommended one on that figure, capped to −1…1.
- Each trip holds at most one lesson. Choosing again replaces it, and choosing the recommendation withdraws it. Weights
  are replayed from the lessons, starting balanced.

### Verdicts

`core/coordinator.py` is the only code that picks a winner. It combines the assessments, drops ruled-out modes and
scores the rest. The baseline recommends the best score. A changed
scenario applies the switch rule below. Each result is stored on the trip as an `Evaluation` (figures plus verdict), and
everything downstream reads it.

### Surge and switching

Riding time is multiplied for modes that share the road: car and bus × 1.5, two-wheeler × 1.3. Cycling and metro are
unaffected, as are walking, waiting and parking. Switch only if the score is better by ≥ 0.15 **and** (≥ 5 min, ≥ ₹15 or
≥ 100 g CO₂ saved). Ties within 0.01 go to lower carbon.

### Shared car

When the traveller is willing and a commuter matches (score ≥ 0.2 and a workable match type), `shared_car` is offered as
its own option: the car journey plus a 5 min pickup wait, less ₹3 and 113 g CO₂ per km. The solo car is unchanged.
Savings and cooperation are recorded only when it is chosen.

## Guardrails

A language model writes templates, never figures. It quotes a value as a placeholder such as `{car.duration_min}`, and
`core/guardrails.py` fills it from computed values. Text is rejected, and the deterministic template used, if it:

- writes a digit or a large number in words, or uses an unknown placeholder;
- names a mode it may not discuss (an agent: its own, the winner, and for Conditions the ruled-out ones; the
  Coordinator: only the winner);
- does not give exactly one argument per agent in each round, or declares another winner or decision.

This covers negotiation, explanations and carpool mediation. Stances, limitations and confidence notes are set by the
server. The checks cannot judge meaning: a sentence with no figure and only permitted modes can still be poorly argued.

## Failure behaviour

| Failure | Result |
|---|---|
| Google routing | Cached route for the demo trip; otherwise that mode is unavailable |
| All modes unavailable | `502 RoutingUnavailableError` |
| Weather | Ignored; the Conditions agent then applies no rain rules |
| Language model (8 s per call, 15 s per negotiation, no retries) | Template |
| Speech synthesis | `503`/`502` on web; the mobile flow returns a script for the device voice |
| Transcription | `502` |
