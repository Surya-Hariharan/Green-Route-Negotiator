# 📝 Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), with
[semantic versioning](https://semver.org/).

## [Unreleased] – 3.0.0

### ⚠️ Breaking

- The database starts fresh. `PREFERENCE_DB_PATH`, `SQLITE_DB_PATH` and `DEFAULT_*` coordinates are gone; use
  `DATABASE_URL`.
- Each scenario has a single `verdict`, replacing `best_mode`, `switch_decision` and `computed_winner`. Negotiation,
  explanation, narration and selection follow it. Previously stored trips cannot be read.
- `scores` replaces `utilities`: fixed reference scales (lower is better) instead of min-max.
- The `weather` agent is now `conditions`. `shared_car` is a separate option; selection no longer takes
  `cooperation_used` or `duration_min`; `surge_factors` replaces `surge_experiment_timings`.
- Every trip, voice and speech route needs a token. Signed-out clients get one from `POST /auth/anonymous`; account ids
  come from the token.
- Cooperation returns real ride offers, with no `departure_hour` and no AI mediation. Baseline responses include `city`
  and `departs_at`.
- Tokens are signed with `JWT_SECRET` and last 7 days. New passwords need 8 characters.
- License changed from MIT to Apache 2.0.

### ✨ Added

- Ride sharing between accounts (`/rides/*`, a Rides page and tab).
- Google and GitHub sign-in on the web, using the authorization-code flow with PKCE.
- First name, last name and phone code on accounts.
- PostgreSQL support, a normalised schema with foreign keys, and Alembic migrations.
- Cities and versioned rate cards for fuel, fares, emissions, parking and waiting.
- `/meta`, `/ready`, `/places/search`, `/places/reverse`, `/users/me/impact`, `/users/me/preference` and account deletion.
- Dockerfiles, `compose.yaml`, production configuration checks and `python -m app.manage`.
- Voice endpoints in the main backend; a web button for the traffic surge.
- Repository checks, CI and documentation under `docs/`.
- An illustrated README with a banner and screenshots.

### 🔄 Changed

- Redesigned web pages, with new date-time, number, dropdown and loading components.
- Four rule-based agents return assessments; Conditions can rule modes out, and air exposure adds to the score.
- Durations are door to door. A surge also slows two-wheelers and buses.
- Each trip teaches the preference weights at most once.
- Language models fill templates with placeholders, so they cannot state figures. Requests are rate limited.
- Invented stations, transit estimates, drivers and the demo trip load only with `DEMO_MODE`, off by default.
- Web and mobile search places through the API; built-in place lists were removed.
- A phone number signs in only to an account without an email.
- Passwords use 600,000 PBKDF2 iterations.
- Dependencies updated, including Expo SDK 58, React Native 0.88, React Router 8, TypeScript 7 (web) and Vite 8.4.
- Codebase reorganised and much reduced, with consistent file names.

### 🐛 Fixed

- Clean backend install failing and the web build not compiling.
- Weather adjustments breaking web searches, and weather being dropped during a surge.
- Web trips missing from the profile; logout not signing out.
- Mobile requests not matching the API; the microphone staying on after a quick tap.
- Sign-up with an email and a phone number failing; taken or removed phone numbers reported wrongly.
- Hardcoded figures shown as real.
- The demo card promising transit estimates it could not show without live routing.
- Saved CO₂ displayed as a negative number in journey history.
- "Get Started" shown to people already signed in.

### 🗑️ Removed

- The automated test suites and test runners, to keep the repository small.
- Vector memory, `/network/negotiate`, debug endpoints, `/users/{id}/impact`, the Expo web target and `PROGRESS.md`.

### 🔒 Security

- Removed the hardcoded signing key and added ownership checks.
- Social sign-in tokens are collected through a short-lived `HttpOnly` cookie, never a URL.
