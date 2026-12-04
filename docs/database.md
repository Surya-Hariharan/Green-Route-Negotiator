# Database

SQLite in WAL mode, defined in `backend/app/db.py`. The file is set by `PREFERENCE_DB_PATH`; relative paths resolve
against `backend/`.

## Relationships

```mermaid
erDiagram
    users ||--o{ preference_lessons : "id = user_id"
    trips ||--o| preference_lessons : "trip_id"
    users ||--o{ trip_history : "id = user_id"
    trips ||--o| trip_history : "trip_id"
```

These are logical only; no foreign keys are declared. `user_id` is either an account id (`usr_…`) or the subject of an
anonymous token (`anon_…`), so preferences and history can exist without a user row.

## Tables

### `users`

| Column | Type | Notes |
|---|---|---|
| id | text | primary key |
| email, phone | text | each unique, one of them set |
| password_hash, salt | text | PBKDF2-HMAC-SHA256 |
| name, location, personality_tag | text | |
| preferred_modes | text | JSON array |
| avatar_url | text | data URL, optional |
| created_at | datetime | UTC |

### `preference_lessons`

At most one row per trip: `id`, `trip_id` (unique), `user_id` (indexed), `time`, `cost`, `carbon`. Weights are not stored;
they are replayed from these rows. Databases from earlier versions may still hold an unused `user_preferences` table.

### `trips`

`trip_id` (primary key), `data`: the whole `Trip` model as JSON.

### `trip_history`

One row per confirmed trip: `trip_id` (primary key), `user_id` (indexed), `selected_mode`, `distance_km`, `carbon_g`,
`cost_inr`, `carbon_saved_vs_car_g`, `cost_saved_vs_car_inr`, `cooperation_used`, `origin_name`, `destination_name`,
`duration_min`, `route_geometry` (GeoJSON), `eco_score`, `created_at` (UTC).

## Schema changes

There is **no migration tool**. At startup, missing tables are created; existing tables are never altered.

- Adding a table needs nothing else.
- Changing a column in a database you must keep needs a hand-written SQL script. Introduce Alembic before the first
  such change in production.
- Changing the `Trip` model can make stored trips unreadable; give new fields defaults.
- Databases created before 3.0.0 are not supported for trips; start with a new file.
- Trips stored before verdicts were introduced cannot be read. Empty the `trips` table; accounts, preferences and history
  are unaffected.

## Backup

Stop the server and copy the database file, or use `sqlite3 greenroute_preferences.db ".backup backup.db"`.
