# 🗄️ Database

[← Documentation](README.md)

PostgreSQL in deployment, SQLite for local runs. Set `DATABASE_URL`; when empty, `backend/greenroute.db` is used.
Tables are declared in `backend/app/db/tables.py` and built by the migrations in `backend/app/migrations/`.

## Relationships

```mermaid
erDiagram
    users ||--o| accounts : "identity"
    accounts ||--o{ account_preferred_modes : ""
    accounts ||--o{ external_identities : "signs in with"
    users ||--o{ trips : "owns"
    users ||--o{ preference_lessons : "learns"
    cities ||--o{ rate_cards : "priced by"
    rate_cards ||--o{ mode_rates : ""
    cities ||--o{ transit_stations : ""
    cities ||--o{ trips : ""
    rate_cards ||--o{ trips : "figures used"
    trips ||--|{ trip_modes : "routed"
    trips ||--|{ trip_evaluations : "judged"
    trips ||--o| trip_selections : "chosen"
    trips ||--o| preference_lessons : "taught"
    accounts ||--o{ ride_offers : "drives"
    ride_offers ||--o{ ride_requests : ""
    accounts ||--o{ ride_requests : "asks"
    trips ||--o{ ride_requests : "for"
```

All relationships are enforced by foreign keys. Deleting a user removes everything they own; deleting a trip leaves a
ride request in place with no trip.

## Identity

| Table | Contents |
|---|---|
| `users` | Anyone who owns data: `id`, `kind` (`account`, `anonymous`, `demo`), `created_at` |
| `accounts` | Email or phone (unique, at least one), password hash (empty for social accounts), name with first and last name, phone code, profile |
| `account_preferred_modes` | One row per preferred mode, ordered |
| `external_identities` | Google or GitHub identities that sign in to an account |

An anonymous device gets a `users` row when it first saves a trip, not when its token is issued.

## Reference data

| Table | Contents |
|---|---|
| `cities` | Centre, radius, currency, whether active |
| `rate_cards` | A city's figures from a date, with their `source`: fuel, walking, cycling and sharing values |
| `mode_rates` | Per card and mode: CO₂/km, fare/km (empty means fuel-derived), parking, waiting, eco score |
| `transit_stations` | Bus and metro stop positions; `is_demo` rows count only in demo mode |

Seeded from `backend/app/seeds/reference.json` by `python -m app.manage seed`. Seeding only adds.

### Changing a figure

Rate cards are history: trips point at the card they were planned with. To change a value, give the city a newer card in
`reference.json` and seed again:

```json
{"id": "coimbatore", "...": "...",
 "rate_card": {"effective_from": "2027-04-01", "source": "Where the figures come from", "fuel_price_inr_per_l": 110.0}}
```

Unlisted fields come from `rate_card_defaults`. The newest card whose date has arrived applies to new trips. To add a
city, add an entry to `cities` and seed.

## Trips

| Table | Contents |
|---|---|
| `trips` | Owner, city, rate card, endpoints, departure, weights, weather, adjustment audit |
| `trip_modes` | One row per mode: routed distance, time, cost, CO₂; legs and geometry as JSON |
| `trip_evaluations` | One per scenario (`baseline`, `surge`): decision, recommended mode, full snapshot as JSON |
| `trip_selections` | The choice and the figures in force, which make up history and impact |
| `preference_lessons` | At most one per trip. Weights are not stored; they are replayed from these rows |

## Ride sharing

| Table | Contents |
|---|---|
| `ride_offers` | Driver, vehicle, endpoints, departure and window, seats, `open` or `cancelled` |
| `ride_requests` | One per rider and offer: `pending`, `accepted`, `declined` or `cancelled` |

Seats left are counted from accepted requests. Accepting locks the offer row on PostgreSQL.

## Migrations

| Revision | Adds |
|---|---|
| `v0001` | Initial schema |
| `v0002` | `external_identities` |
| `v0003` | First name, last name and phone code on accounts |

```bash
cd backend
python -m app.manage setup        # migrate, then seed
python -c "from app.db import migrate; migrate.autogenerate('add something', 'v0004')"
```

After editing `tables.py`, generate a migration against an up-to-date database and review it. Startup applies migrations itself unless `AUTO_MIGRATE` is off, which
it is by default in production; the container runs `setup` before serving.

Files from before this schema (`greenroute_preferences.db`) are not read or converted.

## Housekeeping

```bash
python -m app.manage purge-anonymous --days 90    # idle anonymous devices and their trips
```

Nothing schedules this; run it from a cron job.

## Backup

PostgreSQL: `pg_dump`, or your provider's snapshots. SQLite: `sqlite3 greenroute.db ".backup backup.db"`.
