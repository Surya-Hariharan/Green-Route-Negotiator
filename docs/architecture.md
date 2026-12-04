# Architecture

## Overview

```mermaid
flowchart LR
    Web["Web (React)"] -->|REST /api/v1| API
    Mobile["Mobile (Expo)"] -->|REST /api/v1| API
    subgraph API["Backend (FastAPI)"]
        Routers --> Services --> Core
        Services --> DB[(SQLite)]
        Routers --> DB
    end
    Services --> Google["Google Maps"]
    Services --> Weather["WeatherStack"]
    Services --> Groq
    Services --> Eleven["ElevenLabs"]
    Services --> OSM["OpenStreetMap geocoding"]
    Web --> Photon["Photon place search"]
    Mobile --> Nominatim["Nominatim place search"]
```

## Trip lifecycle

1. **Baseline** – build door-to-door options, apply the agents' adjustments, add a shared car if a commuter matches,
   and have the Coordinator store a verdict.
2. **Narration** – negotiation, explanation, voice and carpool mediation describe that verdict.
3. **Selection** – the choice is recorded; overriding the recommendation teaches the weights, at most once per trip.
4. **Condition change** – a simulated traffic surge slows the road modes and produces a SWITCH or STAY verdict.

## The five agents

```mermaid
flowchart LR
    Options["Door-to-door options"] --> Speed & Cost & Carbon & Conditions
    Speed & Cost & Carbon & Conditions --> Coordinator
    Coordinator --> Verdict["Stored verdict"]
    Verdict --> Narration["Negotiation, explanation, voice"]
    Verdict --> Selection["Selection, history, learning"]
```

All five are fixed rules; see [backend.md](backend.md#agents).

## Design decisions

| Decision | Reason | Trade-off |
|---|---|---|
| Rules decide, the model narrates | Recommendations must be reproducible and checkable | Narration is rejected, and templated, whenever it strays |
| Every external provider is optional | The demo and tests run offline | Several degraded paths to keep working |
| Three layers: routers, services, core | `core` is pure and easy to test | Its types double as response models |
| One implementation per concern, no interface layer | Less indirection to follow | Swapping a provider means editing its module |
| SQLite | No infrastructure to run | One server instance |
| Trips stored as one JSON document | A trip is always read and written whole | Not queryable by field |
| No shared package between web and mobile | Sharing needs workspace and Metro setup for little code | API types exist twice; change both with the backend |
| Surge scales the stored road routes | Comparable before and after, no extra routing call | Does not model rerouting |

## Simulated data

Bus and metro routes, their fares, traffic colouring, the traffic surge and the carpool commuter pool are simulated.
Known stations cover central Chennai only; elsewhere metro is reported unavailable.

## Scaling notes

The first limits are SQLite and in-process caches (speech audio). Moving past one instance means a server database and a
shared cache; the changes stay inside `app/db.py`, `app/services/external.py` and `app/services/voice.py`.
