# Project structure

```
.
├── .github/workflows/   Continuous integration
├── backend/
│   ├── app/
│   │   ├── core/        Pure rules: models, options, agents/, coordinator, scoring, learning, guardrails
│   │   ├── services/    Use cases and external providers
│   │   ├── routers/     HTTP endpoints
│   │   ├── auth.py      Tokens and ownership checks
│   │   ├── config.py    The only reader of environment variables
│   │   ├── db/          Tables, sessions and queries
│   │   ├── migrations/  Alembic revisions
│   │   ├── seeds/       Versioned reference and demo data
│   │   ├── manage.py    Operator commands
│   │   ├── errors.py    Domain errors and their HTTP status
│   │   ├── schemas.py   Request and response bodies
│   │   └── main.py      Application entry point
│   └── tests/
├── frontend/
│   ├── public/          Static assets
│   └── src/
│       ├── api/         HTTP client and validated response types
│       ├── auth/        Session provider and hooks
│       ├── components/  Reusable UI (map/ holds map components)
│       ├── hooks/       Shared data hooks
│       ├── lib/         Framework-free helpers and static data
│       └── pages/       One file per screen; a folder when a screen has parts
├── mobile/
│   ├── assets/          Icons and images
│   └── src/
│       ├── api/         HTTP client and types
│       ├── components/  Reusable UI
│       ├── lib/         Helpers, location, static data
│       ├── navigation/  Navigators
│       ├── providers/   React context providers
│       ├── screens/     Screens and their parts
│       └── voice/       Recording, playback and the voice flow
├── docs/                Documentation
└── scripts/             Repository checks
```

## Where does new code go?

| Adding | Put it in |
|---|---|
| A business rule or formula | `backend/app/core/`, with a test |
| A third-party integration | `backend/app/services/` |
| An endpoint | a router, its bodies in `schemas.py`, then both clients and [api.md](api.md) |
| A web screen | `frontend/src/pages/`, registered in `App.tsx` |
| A mobile screen | `mobile/src/screens/`, registered in `navigation/RootNavigator.tsx` |
| A reusable component | `components/` in that app |

## Separation of concerns

- **Frontend, mobile, backend** are independent projects with their own dependencies and lock files.
- **Shared libraries:** none, deliberately (see [architecture.md](architecture.md#design-decisions)).
- **Infrastructure:** CI, a Dockerfile per web app and API, and `compose.yaml` at the root.
- **Configuration** lives beside the app that reads it; repository-wide editor and git settings live at the root.
- **Tests:** `backend/tests/`; web tests sit next to the file they cover as `*.test.ts`.

Create a new directory when there is something to put in it, not before.
