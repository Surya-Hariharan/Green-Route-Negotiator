# 🌐 Web frontend

[← Documentation](README.md)

React 19, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Zod.

## Routes

| Path | Page | Sign-in |
|---|---|---|
| `/` | Home, with the demo trip in demo mode | required |
| `/trip`, `/trip/:tripId` | Planner, map and agent debate | required |
| `/rides` | Offer rides and answer requests | required |
| `/impact` | Impact dashboard | required |
| `/profile` | Profile, journey history, edit, delete account | required |
| `/how-it-works` | Explainer | – |
| `/login`, `/signup` | Account | – |

All pages except home are lazy loaded. Routes are declared in `src/App.tsx`.

The trip page has three columns on wide screens (planner, map, agents) and three tabs on narrow ones.

## State

| State | Where |
|---|---|
| Server data | TanStack Query, keyed by trip id so trips never show each other's results |
| Current trip (baseline, places) | Router history state, so it survives a refresh |
| Applied surge | Re-read from `GET /trips/{id}` after a refresh |
| Session | `AuthProvider`; token and cached profile in `localStorage` |
| Form and view state | Local component state |

A trip URL opened without history state (for example a shared link) shows the planner.

## API access

All requests go through `src/api/client.ts`, and responses are validated against `src/api/types.ts`. Keep those schemas
in step with `backend/app/schemas.py`. The client signs the user out only on a `401`.

## Sign-in

- Email or phone plus password. Sign-up asks for first and last name, email, an optional phone number and the password
  twice.
- Google and GitHub buttons appear only for providers listed in `/meta`. They are plain links to the API; on return the
  page calls `/auth/oauth/session` once to collect the token. The API must be same-origin (`/api`), which it is behind
  the dev proxy and nginx.

## UI patterns

- Shared pieces: `components/Primitives.tsx` (`Loading`, `ErrorNote`, `Section`, `Bar`).
- Form controls: `DateTimePicker`, `NumberStepper`, `SelectDropdown`; phone codes in `lib/phone.ts`.
- `Loading` uses the animated `LatticeLoader`.
- Every request has a visible loading and error state, with retry where it helps.
- Show real data or an empty state; no sample figures.
- Surfaces use the `glass-pane` and `dark-glass-pane` classes in `styles.css`; accent `#8EE074`.
- Avatars are cropped and shrunk in the browser before upload (`lib/image.ts`).

## Maps, search and speech

- Places are searched through the API (`/places/search`) when the user presses Enter; no places are built into the app.
- The map needs `VITE_GOOGLE_MAPS_API_KEY`; without it the map column says so and the rest keeps working. It rests on the
  default city from `/meta`.
- A **Listen** button appears on narration only when the server has speech configured.
