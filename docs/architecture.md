# 🏗️ Architecture

[← Documentation](README.md)

## Overview

```mermaid
flowchart LR
    Web["Web (React)"] -->|REST /api/v1| API
    Mobile["Mobile (Expo)"] -->|REST /api/v1| API
    subgraph API["Backend (FastAPI)"]
        Routers --> Services --> Core
        Services --> DB[(PostgreSQL or SQLite)]
        Routers --> DB
    end
    Services --> Google["Google Routes and Geocoding"]
    Services --> OSM["OpenStreetMap geocoding"]
    Services --> Weather["WeatherStack"]
    Services --> Groq
    Services --> Eleven["ElevenLabs"]
    Services --> OAuth["Google and GitHub sign-in"]
```

## Trip lifecycle

1. **Baseline:** build door-to-door options from the city's rate card, apply the agents' adjustments, add a shared car if
   an offered ride covers the whole journey, and have the Coordinator store a verdict.
2. **Narration:** negotiation, explanation and voice describe that verdict.
3. **Selection:** the choice is recorded. Overriding the recommendation teaches the weights, at most once per trip.
4. **Condition change:** a simulated traffic surge slows the road modes and produces a `SWITCH` or `STAY` verdict.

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
| Every external provider is optional | The demo runs without any key | Several degraded paths to keep working |
| Three layers: routers, services, core | `core` is pure and has no I/O | Its types double as response models |
| One implementation per concern, no interface layer | Less indirection to follow | Swapping a provider means editing its module |
| PostgreSQL, with SQLite for local runs | Real constraints and concurrency, nothing to install for development | Two databases to keep compatible |
| Figures in versioned rate cards | Change without a release; old trips keep their numbers | Needs seeding |
| Verdicts stored as immutable JSON snapshots | A verdict is read whole and never edited | Their inner fields are not queryable |
| No shared package between web and mobile | Sharing needs workspace and Metro setup for little code | API types exist twice; change both with the backend |
| Surge scales the stored road routes | Comparable before and after, no extra routing call | Does not model rerouting |
| Social sign-in handled by the server | No provider secret or token in the browser | Web only for now |

## Real and simulated

| Data | Source |
|---|---|
| Road routes | Google Routes; in demo mode the demo trip falls back to a recorded route |
| Place search | Google Geocoding, falling back to OpenStreetMap |
| Rides | Offers published by users |
| Fares, emissions, parking, waiting | Seeded rate cards: estimates until verified |
| Traffic surge and traffic colouring | Simulated |
| Bus and metro, demo drivers, demo trip | Invented, and only in demo mode |

Without demo mode, bus and metro are reported unavailable until a real transit source is connected.

## Scaling notes

Run one API process: rate limits, geocoding results and speech audio are cached in memory. Moving past one instance
means a shared store for those; the changes stay inside `app/services/`.
