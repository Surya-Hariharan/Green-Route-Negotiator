# 🗂️ Project structure

[← Documentation](README.md)

```
.
├── .github/workflows/   Continuous integration
├── assets/              Banner and screenshots used by the README
├── backend/
│   ├── Dockerfile       API image; docker-entrypoint.sh checks, migrates and serves
│   └── app/
│       ├── core/        Pure rules: models, options, agents/, coordinator, scoring, learning, matching, guardrails
│       ├── services/    Use cases and external providers
│       ├── routers/     HTTP endpoints
│       ├── db/          Tables, sessions and queries
│       ├── migrations/  Alembic revisions
│       ├── seeds/       Versioned reference and demo data
│       ├── auth.py      Tokens and ownership checks
│       ├── config.py    The only reader of environment variables
│       ├── manage.py    Operator commands
│       ├── errors.py    Domain errors and their HTTP status
│       ├── schemas.py   Request and response bodies
│       └── main.py      Application entry point
├── frontend/
│   ├── Dockerfile       Builds the app and serves it with nginx (nginx.conf.template)
│   ├── public/          Static images
│   └── src/
│       ├── api/         HTTP client and validated response types
│       ├── auth/        Session provider and hooks
│       ├── components/  Reusable UI (map/ holds the map and place input)
│       ├── hooks/       Shared data hooks
│       ├── lib/         Framework-free helpers
│       └── pages/       One file per screen; a folder when a screen has parts
├── mobile/
│   ├── assets/          Icons and images
│   └── src/
│       ├── api/         HTTP client and types
│       ├── components/  Reusable UI
│       ├── lib/         Helpers, location, deployment info
│       ├── navigation/  Navigators
│       ├── providers/   React context providers
│       ├── screens/     Screens and their parts
│       └── voice/       Recording, playback and the voice flow
├── docs/                Documentation
├── scripts/             Repository checks
└── compose.yaml         PostgreSQL, API and web together
```

## Where does new code go?

| Adding | Put it in |
|---|---|
| A business rule or formula | `backend/app/core/` |
| A third-party integration | `backend/app/services/` |
| A table or column | `backend/app/db/tables.py` plus a [migration](database.md#migrations) |
| An endpoint | a router, its bodies in `schemas.py`, then both clients and [api.md](api.md) |
| An environment variable | `config.py`, both `.env.example` files, `compose.yaml` and [deployment.md](deployment.md) |
| A web screen | `frontend/src/pages/`, registered in `App.tsx` |
| A mobile screen | `mobile/src/screens/`, registered in `navigation/RootNavigator.tsx` |
| A reusable component | `components/` in that app |

## Separation of concerns

- **Frontend, mobile and backend** are independent projects with their own dependencies; web and mobile have lock files.
- **Shared libraries:** none, deliberately (see [architecture.md](architecture.md#design-decisions)).
- **Infrastructure:** CI, a Dockerfile for the API and the web app, and `compose.yaml` at the root.
- **Configuration** lives beside the app that reads it; repository-wide editor and git settings live at the root.

Create a new directory when there is something to put in it, not before.
