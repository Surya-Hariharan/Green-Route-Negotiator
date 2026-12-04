# Web frontend

React 19, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Zod.

## Routes

| Path | Page | Sign-in |
|---|---|---|
| `/` | Home and demo trip | required |
| `/trip`, `/trip/:tripId` | Planner, map, decision, negotiation | required |
| `/profile` | Profile, journey history, edit | required |
| `/impact` | Impact dashboard | required |
| `/how-it-works` | Explainer | – |
| `/login`, `/signup` | Account | – |

All except the home page are lazy loaded. Routes are declared in `src/App.tsx`.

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

All requests go through `src/api/client.ts`, and every response is validated against `src/api/types.ts`. Keep those
schemas in step with `backend/app/schemas.py`. The client signs the user out only on a `401`.

## UI patterns

- Shared pieces: `components/Primitives.tsx` (`Loading`, `ErrorNote`, `Section`, `Bar`).
- Every request has a visible loading and error state, with retry where it helps.
- Show real data or an empty state; no sample figures.
- Surfaces use the `glass-pane` and `dark-glass-pane` classes in `styles.css`; accent `#8EE074`.
- Breakpoints: `sm` 640, `md` 1024, `lg` 1440.

## Maps and search

`MapView` needs `VITE_GOOGLE_MAPS_API_KEY`; without it a notice replaces the map. Place search combines a built-in list
with Photon (OpenStreetMap), limited to India.
