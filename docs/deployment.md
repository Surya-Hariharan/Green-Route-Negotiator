# Deployment

No hosting configuration is included yet, and these steps have not been exercised against a hosted environment.

## Environment variables

### Backend (`backend/.env`)

| Variable | Default | Purpose |
|---|---|---|
| `JWT_SECRET` | random per run | **Required in production.** 32+ random characters |
| `JWT_TTL_SECONDS` | 604800 | Account token lifetime |
| `RATE_LIMIT_AUTH_PER_MIN` | 10 | Sign-in and anonymous tokens per address; 0 is off |
| `RATE_LIMIT_PROVIDER_PER_MIN` | 60 | Provider-backed routes per address; see [security](security.md#rate-limits) |
| `GOOGLE_MAPS_API_KEY` | – | Routing and geocoding |
| `WEATHERSTACK_API_KEY` | – | Weather |
| `GROQ_API_KEY` | – | Narration and voice intent |
| `GROQ_MODEL_EXPLANATION`, `GROQ_MODEL_NEGOTIATION`, `GROQ_MODEL_INTENT` | `openai/gpt-oss-20b` | Must support forced tool calls |
| `ELEVENLABS_API_KEY` | – | Speech; required for voice input |
| `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL`, `ELEVENLABS_STT_MODEL_ID` | see example | Voice settings |
| `ELEVENLABS_REQUEST_TIMEOUT_S` | 20 | Synthesis timeout |
| `PREFERENCE_DB_PATH` | `greenroute_preferences.db` | Database file (`SQLITE_DB_PATH` also accepted) |
| `DEFAULT_ORIGIN_LON/LAT`, `DEFAULT_DEST_LON/LAT` | Coimbatore demo | Trip served from cache when routing fails |
| `CORS_ALLOW_ORIGINS` | local dev origins | Comma-separated; needed only for cross-origin browsers |
| `GREENROUTE_ENV` | `development` | Reported by `/health` |
| `LOG_LEVEL` | `INFO` | |

### Web (`frontend/.env.local`)

| Variable | Purpose |
|---|---|
| `VITE_GOOGLE_MAPS_API_KEY` | Map. Public in the bundle: restrict by HTTP referrer |
| `VITE_API_BASE_URL` | Defaults to `/api/v1` |
| `GREENROUTE_API_PROXY_TARGET` | Dev and preview proxy only |

### Mobile (`mobile/.env`)

See [mobile.md](mobile.md#configuration).

## Backend

```bash
cd backend
pip install .
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

- Run **one process**: SQLite and the audio caches are local to it.
- Keep the database on persistent storage.
- Terminate TLS in front of it.
- Health check: `GET /api/v1/health`.

## Web

```bash
cd frontend
npm ci && npm run build     # output in dist/
```

Serve `dist/` as static files with two rules: forward `/api/*` to the backend, and return `index.html` for unknown paths.

## Mobile

Set `GOOGLE_MAPS_API_KEY` and an **HTTPS** `EXPO_PUBLIC_API_URL`, then build a release with `npx expo prebuild --clean`
followed by your Gradle or Xcode release build (or EAS). Configure your own signing key.

## Release checklist

- [ ] `node scripts/check.mjs` passes
- [ ] `JWT_SECRET` set
- [ ] Keys restricted and different from development
- [ ] Database backed up
- [ ] [CHANGELOG.md](../CHANGELOG.md) updated
