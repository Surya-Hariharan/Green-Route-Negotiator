# 🛠️ Development

[← Documentation](README.md)

## Setup

Requirements: Python 3.11–3.15, Node 24 or newer (or 22.22+), and for mobile an Android SDK or Xcode. Commands are in the
[README](../README.md#-run-the-demo-no-api-keys). Environment variables are listed in
[deployment.md](deployment.md#environment-variables).

The API uses SQLite and migrates and seeds itself on start, so there is no database to install.

### Working without provider keys

Set `DEMO_MODE=1`. The demo trip (Tidel Park → PSG Tech) then has a recorded road route, and invented drivers answer the
ride search (they never accept). Narration uses templates. Bus and metro estimates are built on a live car route, so
they also need `GOOGLE_MAPS_API_KEY`.

The web dev server proxies `/api` to port 8000. The mobile app calls port 8000 on the machine running Metro, so for a
physical device start the backend with `--host 0.0.0.0`.

## Checks

```bash
node scripts/check.mjs            # naming, backend lint, web lint and build, mobile typecheck
```

| App | Individual commands |
|---|---|
| Backend | `ruff check app`, `python -m app.manage setup` |
| Web | `npm run lint`, `npm run build` |
| Mobile | `npm run typecheck` |
| Repository | `node scripts/check-naming.mjs` |

CI also builds the container images with `docker compose build`.

> ⚠️ **There is no automated test suite** at present. Verify changed behaviour by running the apps, and say how you did
> it in the pull request.

## Workflow

1. Branch from `main`: `feat/…`, `fix/…`, `docs/…`, `refactor/…`, `chore/…`.
2. Make one focused change, with its documentation.
3. Run the checks.
4. Commit using [Conventional Commits](https://www.conventionalcommits.org/) (`fix(web): keep the token on timeout`).
5. Open a pull request. See [CONTRIBUTING.md](../CONTRIBUTING.md).

## Naming conventions

| Thing | Convention | Example |
|---|---|---|
| Directories (TypeScript, docs) | kebab-case | `components/map/` |
| Directories and modules (Python) | snake_case | `app/services/` |
| React component files | PascalCase `.tsx` | `TripSections.tsx` |
| Web pages / mobile screens | suffix `Page` / `Screen` | `ProfilePage.tsx`, `HomeScreen.tsx` |
| Hooks | `useX`, file named after the hook | `useHistory.ts` |
| Other TypeScript modules | camelCase `.ts` | `format.ts` |
| Stylesheets | kebab-case `.css` | `lattice-loader.css` |
| Providers | suffix `Provider` | `SessionProvider.tsx` |
| Components, types, classes | PascalCase | `RouteMap`, `ModeMetrics` |
| Functions and variables | camelCase (TS), snake_case (Python) | `useTrip`, `route_all_modes` |
| Constants | UPPER_SNAKE_CASE | `SURGE_FACTORS` |
| Python exceptions | suffix `Error` | `GuardrailError` |
| URL paths | kebab-case, under `/api/v1` | `/trips/{id}/condition-change` |
| JSON fields and database columns | snake_case | `duration_min` |
| Environment variables | UPPER_SNAKE_CASE | `JWT_SECRET` |
| Documentation | kebab-case `.md`; root community files in capitals | `project-structure.md` |

**Enforcement:** file and directory names by `scripts/check-naming.mjs`; Python identifiers by ruff's `N` rules; component
exports by oxlint. The rest is checked in review.

Tool-mandated names are exempt: `App.tsx`, `index.js`, `main.tsx`, `*.config.js`, `vite-env.d.ts`.

## Style

- Follow `.editorconfig`; lines up to 120 characters.
- Prefer a plain function to a class, and a direct call to an abstraction with one implementation.
- Comment the reason, not the action.

## README media

Screenshots live in `assets/screenshots/`. Take them in demo mode with made-up accounts, keep them as JPEG, and never
include real people's details or keys.
