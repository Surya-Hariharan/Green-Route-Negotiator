# Security

To report a vulnerability, follow [SECURITY.md](../SECURITY.md).

## Authentication

- Email or phone plus password; PBKDF2-HMAC-SHA256, 100,000 iterations, per-user salt, constant-time comparison.
- HS256 JWT signed with `JWT_SECRET`, valid 7 days by default. There is no refresh or revocation; rotating the secret
  signs everyone out.
- Web keeps the token in `localStorage`; mobile in the OS keystore.

## Authorization

- Every caller needs a token this server signed: an account's, or an anonymous one from `POST /auth/anonymous`
  (valid for a year).
- Every trip route, including spoken narration of a trip, acts only on the caller's own trips.
- Profile, history and impact endpoints require an account and return only its data.
- Voice and speech endpoints require a token. Audio clips are fetched by their random id.

## Rate limits

Per client address, per minute: 10 for sign-up, login and anonymous tokens; 60 for routes that spend provider quota.
Counts are in memory and per instance. Behind a reverse proxy, run uvicorn with `--proxy-headers` and
`--forwarded-allow-ips`, or every user shares the proxy's address.

## Handling data and secrets

- Secrets come from environment files that git ignores. Never commit one.
- Provider error bodies are logged, not returned. HTTP client request logging is off because URLs can carry keys.
- Inputs are validated and size-limited (text, audio, avatars).
- Trip coordinates and place text are sent to the routing, geocoding, weather, language and speech providers.

## Known gaps

Address these before exposing the service publicly.

| Gap | Risk | Suggested fix |
|---|---|---|
| Anyone may request anonymous tokens | Quota abuse from many addresses | Require an account for paid features, or app attestation |
| Weather provider uses plain HTTP | API key visible in transit | Use a plan with HTTPS |
| Web token in `localStorage` | Exposed by any script injection | `HttpOnly` cookie plus CSRF protection |
| No email or phone verification, no password reset | Account squatting, lock-out | Add a verification provider |
| Dependencies are not scanned automatically | Known vulnerabilities go unnoticed | Enable Dependabot and an audit step |
