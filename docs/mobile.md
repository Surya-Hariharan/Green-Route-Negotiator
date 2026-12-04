# 📱 Mobile app

[← Documentation](README.md)

Expo SDK 58 / React Native 0.88 (New Architecture), React Navigation, `react-native-maps`.

## Screens

Tabs: Home, Trip Workspace, Rides, How It Works, Profile. Log in and sign up open as modals. Screens other than Home are
loaded on first use. Planning works without an account, under an anonymous token the server issues to the device.

- The **Rides** tab (signed in) publishes offers and handles requests; the trip screen lists rides that fit.
- Places are searched through the API, and the demo trip appears only when the server is in demo mode.
- Accounts sign in with email or phone and password. **Google and GitHub sign-in are web only**, and accounts created
  that way have no password, so they cannot sign in here yet.

## State

- `providers/SessionProvider.tsx`: sign-in and the spoken-recommendation setting. Tokens are in the OS keystore and are
  discarded only when the server rejects them.
- `api/client.ts` obtains and keeps the anonymous token used while signed out.
- `lib/meta.ts` fetches what the deployment offers from `/meta`.
- `screens/useTrip.ts`: everything about the trip on screen. Responses for an earlier trip are ignored.

## Voice flow

Hold the mic → record → `/voice/transcribe` → `/voice/interpret` → `/trips/baseline` → `/voice/narrate` → trip screen.

- Needs `ELEVENLABS_API_KEY` on the backend.
- The microphone permission is requested on first press.
- Closing the sheet cancels every remaining step.
- If server audio is missing or does not start, the device voice reads the script.
- Narration failure never fails the trip.

## Run

```bash
cd mobile
npm install
npm run android        # or: npm run ios
```

For a physical device, start the backend with `--host 0.0.0.0`.

## Configuration

| Variable | Use |
|---|---|
| `GOOGLE_MAPS_API_KEY` | Native map, applied at build time. Restrict it to the app's package and signing key |
| `EXPO_PUBLIC_API_URL` | Backend address for builds; leave unset in development |

After changing native dependencies, icons or `app.config.js`, run `npx expo prebuild --clean` and rebuild.

> The app passes the type check, but has not been run on a device or emulator since the schema redesign.
