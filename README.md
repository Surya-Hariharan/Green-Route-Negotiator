# 🌱 GreenRoute Negotiator

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

A multi-modal trip planner for Indian cities. It compares car, two-wheeler, cycling, bus, metro and a shared car on
door-to-door time, cost and carbon. Four rule-based specialist agents assess the options, a coordinator decides, and the
planner learns what each user cares about.

**The winner is always computed. A language model may narrate it, never choose it.**

## Features

- Deterministic, explainable scoring on fixed scales, with preference learning
- A conditions agent that weighs rain and air quality and rules unsafe options out
- One stored verdict per scenario, followed by the debate, explanation and voice narration
- Simulated traffic surge with a SWITCH / STAY decision
- Ride sharing between users: offer a ride, ask for a seat, share contacts once accepted
- Journey history and an impact dashboard
- Per-city fares and emission factors as versioned data
- PostgreSQL, migrations, containers and production configuration checks
- Hold-to-talk voice planning on mobile, spoken narration on web
- Demo mode with clearly labelled invented data, off by default

## Quick start

Needs Python 3.11–3.15 and Node 24 or newer (or 22.22+).

```bash
# API on http://localhost:8000 (interactive docs at /docs). Uses SQLite and sets itself up on first start.
cd backend
python -m venv .venv
.venv\Scripts\activate                 # macOS/Linux: source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env                   # first time only; add your keys
uvicorn app.main:app --reload --port 8000
```

```bash
# Web on http://localhost:5173
cd frontend
npm install
npm run dev
```

```bash
# Mobile (needs an Android or iOS toolchain)
cd mobile
npm install
npm run android                        # or: npm run ios
```

Or run the whole stack with PostgreSQL: see [deployment](docs/deployment.md).

Run every check with `node scripts/check.mjs`.

## Repository layout

| Path | Contents |
|---|---|
| [`backend/`](backend/) | FastAPI service and its tests |
| [`frontend/`](frontend/) | React web app |
| [`mobile/`](mobile/) | Expo / React Native app |
| [`docs/`](docs/README.md) | All project documentation |
| [`scripts/`](scripts/) | Repository checks |
| [`.github/`](.github/) | Continuous integration |

## Documentation

Start at the [documentation index](docs/README.md). Most useful first reads:
[architecture](docs/architecture.md), [development](docs/development.md), [API](docs/api.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Report vulnerabilities as
described in [SECURITY.md](SECURITY.md).

## License

Copyright 2026 Surya Hariharan. Licensed under the [Apache License 2.0](LICENSE); see [NOTICE](NOTICE).
