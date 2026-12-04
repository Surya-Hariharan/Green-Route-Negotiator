# Mobile app

Expo SDK 58 / React Native 0.88 (New Architecture), React Navigation, `react-native-maps`.

## Screens

Tabs: Home, Trip Workspace, How It Works, Profile. Log in and sign up open as modals. Screens other than Home are loaded
on first use. Planning works without an account, under an anonymous token the server issues to the device.

## State

- `providers/SessionProvider.tsx`: sign-in and the spoken-recommendation setting. Tokens are in the OS keystore and are
  discarded only when the server rejects them.
- `api/client.ts` obtains and keeps the anonymous token used while signed out.
- `screens/useTrip.ts`: everything about the trip on screen. Responses for an earlier trip are ignored.

## Voice flow

Hold the mic → record → `/voice/transcribe` → `/voice/interpret` → `/trips/baseline` → `/voice/narrate` → trip screen.

- Needs `ELEVENLABS_API_KEY` on the backend.
- The microphone permission is requested on first press.
- Closing the sheet cancels every remaining step.
- If server audio is missing or does not start, the device voice reads the script.
- Narration failure never fails the trip.

## Configuration

| Variable | Use |
|---|---|
| `GOOGLE_MAPS_API_KEY` | Native map, applied at build time |
| `EXPO_PUBLIC_API_URL` | Backend address for builds; unset in development |

After changing native dependencies, icons or `app.config.js`, run `npx expo prebuild --clean` and rebuild.

## Rides and places

The Rides tab (signed in) publishes offers and handles requests; the trip screen lists rides that fit. Places are searched
through the API, and the demo trip appears only when the server is in demo mode.
