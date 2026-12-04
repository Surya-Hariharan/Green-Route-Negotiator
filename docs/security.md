# 🔒 Security

[← Documentation](README.md)

To report a vulnerability, follow [SECURITY.md](../SECURITY.md).

## Authentication

- Email or phone plus password; PBKDF2-HMAC-SHA256, 600,000 iterations, per-user salt, constant-time comparison.
- A phone number signs in only to an account without an email, and cannot be changed there. On an account with an
  email it is an unverified contact detail.
- Optional Google and GitHub sign-in: authorization-code flow with PKCE and a state cookie. Only a
  provider-verified email is accepted. The token is collected through a short-lived `HttpOnly` cookie, never a URL.
  An identity is never attached to an existing password account with the same email, because sign-up does not verify
  addresses. Such accounts have no password, so they cannot sign in on mobile yet.
- HS256 JWT signed with `JWT_SECRET`, valid 7 days by default. There is no refresh or revocation; rotating the secret
  signs everyone out. Tokens of a deleted account stop working.
- Web keeps the token in `localStorage`; mobile in the OS keystore.

## Authorization

- Every caller needs a token this server signed: an account's, or an anonymous one from `POST /auth/anonymous`
  (valid for a year).
- Every trip route, including spoken narration of a trip, acts only on the caller's own trips.
- Profile, history, impact and ride endpoints require an account.
- A ride offer can be cancelled, and its requests answered, only by its driver; a request withdrawn only by its rider.
- Voice, speech and place search require a token. Audio clips are fetched by their random id.

## Ride-sharing privacy

- A rider sees offers only for their own trip: the driver's first name, vehicle, place names, times, and positions
  rounded to about 100 m.
- Email or phone is revealed to both sides only after the driver accepts.
- A request must fit the rider's own trip, so offers cannot be browsed at will.

## Rate limits

Per client address, per minute: 10 for sign-up, login, anonymous tokens and social sign-in; 60 for routes that spend provider quota or
create ride data. Counts are in memory and per instance. Behind a reverse proxy, run uvicorn with `--proxy-headers` and
`--forwarded-allow-ips`, or every user shares the proxy's address.

## Handling data and secrets

- Secrets come from environment files that git ignores. Never commit one.
- Production refuses to start with a weak secret, SQLite, demo mode or wildcard CORS.
- Provider error bodies are logged, not returned. HTTP client request logging is off because URLs can carry keys.
- Inputs are validated and size-limited (text, audio, avatars).
- Trip coordinates and place text are sent to the routing, geocoding, weather, language and speech providers.
- Users can delete their account, which removes their trips, preferences and rides.

## Known gaps

Address these before exposing the service publicly.

| Gap | Risk | Suggested fix |
|---|---|---|
| Ride sharing has no identity or vehicle verification, reporting, blocking or ratings | Strangers meet on the strength of an email address | Verify accounts, add report and block, publish safety terms |
| No email or phone verification, no password reset | Impersonation, lock-out; anyone can claim an address or number first, and numbers are unique | Add a verification provider |
| No privacy policy or terms | Location and contact data processed without notice | Write them; check India's DPDP Act obligations |
| Anyone may request anonymous tokens | Quota abuse from many addresses | Require an account for paid features, or app attestation |
| Weather provider uses plain HTTP | API key visible in transit | Use a plan with HTTPS |
| Web token in `localStorage` | Exposed by any script injection | `HttpOnly` cookie plus CSRF protection |
| No automated test suite | Regressions reach users unnoticed | Restore tests for scoring, auth and ride sharing |
| Dependencies are not scanned automatically | Known vulnerabilities go unnoticed | Enable Dependabot and an audit step |
