# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), with
[semantic versioning](https://semver.org/).

## [Unreleased] – 3.0.0

### Added

- Ride sharing between accounts (`/rides/*`, a Rides page and tab), replacing the invented commuter pool.
- PostgreSQL support, a normalised schema with foreign keys, and Alembic migrations.
- Cities and versioned rate cards holding fuel, fares, emissions, parking and waiting figures.
- `/meta`, `/ready`, `/places/search`, `/places/reverse` and account deletion.
- Dockerfiles, `compose.yaml`, production configuration checks, and `python -m app.manage`.
- Voice endpoints in the main backend, so mobile voice planning targets one API.
- `/users/me/impact` and `/users/me/preference`.
- Backend tests, repository checks, CI workflow, and documentation under `docs/`.
- A web button for the traffic surge.

### Changed

- **Breaking:** the database starts fresh. `PREFERENCE_DB_PATH`, `SQLITE_DB_PATH` and `DEFAULT_*` coordinates are gone;
  use `DATABASE_URL`.
- **Breaking API:** cooperation returns real ride offers, takes no `departure_hour` and has no AI mediation; baseline
  responses include `city` and `departs_at`.
- Invented stations, transit estimates, drivers and the demo trip load only with `DEMO_MODE`, off by default.
- Web and mobile search places through the API; built-in place lists were removed.
- Passwords use 600,000 PBKDF2 iterations.
- **Breaking API:** each scenario now has a single `verdict`. It replaces `best_mode` (baseline), `switch_decision`
  (condition change) and `computed_winner` (negotiation). Previously stored trips cannot be read.
- Negotiation, explanation, spoken narration and selection follow that verdict, so they can no longer disagree.
- **Breaking API:** `scores` replaces `utilities`. Scoring uses fixed reference scales (lower is better) instead of
  min-max across the available options.
- Durations are door to door: transit now includes walking and waiting.
- **Breaking API:** the `weather` agent is now `conditions`. The four agents are rule-based modules that return
  assessments. Conditions can rule modes out, and air exposure adds to the score instead of inflating CO2.
- **Breaking API:** `shared_car` is a separate option instead of a silent discount on the car. Selection no longer takes
  `cooperation_used` or `duration_min`, and `surge_factors` replaces `surge_experiment_timings`.
- A surge now slows two-wheelers and buses too. Each trip teaches the preference weights at most once, a stated priority
  applies to its trip, and history records the figures in force. `GET /trips/{trip_id}` reloads a stored trip.
- **Breaking API:** every trip, voice and speech route needs a token. Signed-out clients get one from
  `POST /auth/anonymous`, `user_id` is gone from the baseline request, and only a trip's owner can use it.
- Language models now fill templates with placeholders, so they cannot state figures. Requests are rate limited, and
  non-finite numbers are refused.
- Dependencies updated to current stable releases, including Expo SDK 58, React Native 0.88, React Router 8,
  TypeScript 7 (web), Vite 8.4 and Vitest 5. Node 22.22+ and Python up to 3.15 are supported.
- **License changed from MIT to Apache 2.0.**
- Codebase rewritten to roughly a third of its previous size, with a flat backend layout.
- Files and directories renamed to one convention.
- Tokens are signed with `JWT_SECRET` and last 7 days; earlier tokens are invalid. New passwords need 8 characters.
- Account ids come from the token.
- Bus and metro no longer snap to distant stations; metro is unavailable away from known ones.
- Smaller images and lazy loading for faster startup.

### Fixed

- Clean backend install failing and the web build not compiling.
- Weather adjustments breaking web searches; weather missing from responses and dropped during a surge.
- Web trips not appearing in the profile; logout not signing out.
- Mobile requests not matching the API; the microphone staying on after a quick tap.
- Figures shown as real that were hardcoded.

### Removed

- Vector memory, `/network/negotiate`, debug endpoints, and `/users/{id}/impact`.
- The Expo web target.
- `PROGRESS.md`.

### Security

- Removed the hardcoded signing key and added ownership checks.
