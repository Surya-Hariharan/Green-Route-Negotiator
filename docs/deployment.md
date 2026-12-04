# 🚢 Deployment

[← Documentation](README.md)

The repository ships Dockerfiles and a Compose file. The stack has been run locally and its images build in CI; it has
not been deployed to a hosted platform.

**Jump to:** [Docker](#the-whole-stack-with-docker) · [Production checks](#production-checks) ·
[Social sign-in](#social-sign-in) · [Environment variables](#environment-variables) ·
[Before launch](#before-launch)

## The whole stack with Docker

```bash
cp .env.example .env          # set POSTGRES_PASSWORD, JWT_SECRET, GOOGLE_MAPS_API_KEY
docker compose up --build -d  # web on http://localhost:8080
```

`db` is PostgreSQL with a named volume, `api` checks its configuration, migrates, seeds and serves, and `web` is nginx
serving the built app and forwarding `/api/`. Only `web` is published. Put TLS in front of it.

## Production checks

With `GREENROUTE_ENV=production` the API refuses to start unless:

- `JWT_SECRET` has 32 or more characters;
- `DATABASE_URL` points to PostgreSQL;
- `DEMO_MODE` is off;
- `GOOGLE_MAPS_API_KEY` is set;
- `CORS_ALLOW_ORIGINS` does not contain `*`;
- `PUBLIC_WEB_URL` uses `https` (or is localhost) when social sign-in is configured.

`python -m app.manage check` reports the same. Interactive API docs are disabled in production.

## Social sign-in

Optional, web only. A button appears once both values for that provider are set; restart the API afterwards.
`PUBLIC_WEB_URL` must be the address in the browser's address bar (`localhost` and `127.0.0.1` are not the same),
and `https` anywhere but on your own machine.

- **Google:** in Google Cloud console, under APIs & Services → Credentials, create an OAuth client ID of type
  *Web application*. Add the redirect URI `<PUBLIC_WEB_URL>/api/v1/auth/oauth/google/callback`. While the consent
  screen is in testing, only listed test users can sign in.
- **GitHub:** under Settings → Developer settings → OAuth Apps, create an app with the callback URL
  `<PUBLIC_WEB_URL>/api/v1/auth/oauth/github/callback`.

## Environment variables

### Backend

| Variable | Default | Purpose |
|---|---|---|
| `GREENROUTE_ENV` | `development` | `production` turns the checks on |
| `DATABASE_URL` | SQLite file | `postgresql://…`; `postgres://…` is accepted too |
| `DATABASE_POOL_SIZE` | 5 | PostgreSQL connections held |
| `AUTO_MIGRATE` | on outside production | Migrate and seed on startup |
| `DEMO_MODE` | off | Invented stations, drivers, transit estimates and the demo trip |
| `DEFAULT_CITY` | `coimbatore` | Rates used outside every seeded city |
| `JWT_SECRET` | random per run | **Required in production.** 32+ random characters |
| `JWT_TTL_SECONDS` | 604800 | Account token lifetime |
| `PUBLIC_WEB_URL` | `http://localhost:5173` | Where browsers reach the web app; social sign-in returns here |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` | – | [Google sign-in](#social-sign-in) |
| `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET` | – | [GitHub sign-in](#social-sign-in) |
| `RATE_LIMIT_AUTH_PER_MIN` | 10 | Sign-in and anonymous tokens per address; 0 is off |
| `RATE_LIMIT_PROVIDER_PER_MIN` | 60 | Provider-backed routes per address; see [security](security.md#rate-limits) |
| `CORS_ALLOW_ORIGINS` | local dev origins | Needed only for cross-origin browsers |
| `FORWARDED_ALLOW_IPS` | `127.0.0.1` | Container only: proxies trusted for the client address |
| `GOOGLE_MAPS_API_KEY` | – | Routing and geocoding |
| `GEOCODER_USER_AGENT` | `GreenRouteNegotiator/3.0` | Identifies you to OpenStreetMap's geocoder |
| `WEATHERSTACK_API_KEY` | – | Weather |
| `GROQ_API_KEY` | – | Narration and voice intent |
| `GROQ_MODEL_EXPLANATION`, `GROQ_MODEL_NEGOTIATION`, `GROQ_MODEL_INTENT` | `openai/gpt-oss-20b` | Must support forced tool calls |
| `ELEVENLABS_API_KEY` | – | Speech; required for voice input |
| `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL`, `ELEVENLABS_STT_MODEL_ID` | see example | Voice settings |
| `ELEVENLABS_REQUEST_TIMEOUT_S` | 20 | Synthesis timeout |
| `LOG_LEVEL` | `INFO` | |

### Web

| Variable | Purpose |
|---|---|
| `VITE_GOOGLE_MAPS_API_KEY` | Map. Public in the bundle: a separate key restricted by HTTP referrer |
| `VITE_API_BASE_URL` | Defaults to `/api/v1` |
| `GREENROUTE_API_PROXY_TARGET` | Dev and preview proxy only |
| `API_UPSTREAM` | Container only: where nginx forwards `/api/` |

### Mobile

See [mobile.md](mobile.md#configuration).

## Without Docker

```bash
cd backend
pip install .
python -m app.manage setup
uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips <proxy address>

cd ../frontend && npm ci && npm run build    # serve dist/, forward /api/*, fall back to index.html
```

## Probes

`GET /api/v1/health` says the process is up. `GET /api/v1/ready` returns `503` until the database answers and holds
reference data.

## Limits to keep in mind

Run **one API process**. Rate limits, geocoding results and audio clips are held in memory; running several needs a
shared store such as Redis first.

## Mobile

Set `GOOGLE_MAPS_API_KEY` and an **HTTPS** `EXPO_PUBLIC_API_URL`, then build a release with `npx expo prebuild --clean`
followed by your Gradle or Xcode release build (or EAS). Configure your own signing key.

## Before launch

- [ ] `node scripts/check.mjs` passes
- [ ] Rate cards verified against current local figures ([database.md](database.md#changing-a-figure))
- [ ] The [known gaps](security.md#known-gaps) reviewed, especially ride-sharing safety
- [ ] Keys restricted and different from development
- [ ] Database backups scheduled, and `purge-anonymous` run periodically
- [ ] [CHANGELOG.md](../CHANGELOG.md) updated
