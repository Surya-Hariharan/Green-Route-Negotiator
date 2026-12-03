# Security

To report a vulnerability, follow [SECURITY.md](../SECURITY.md).

## Authentication

- Email or phone plus password; PBKDF2-HMAC-SHA256, 100,000 iterations, per-user salt, constant-time comparison.
- HS256 JWT signed with `JWT_SECRET`, valid 7 days by default. There is no refresh or revocation; rotating the secret
  signs everyone out.
- Web keeps the token in `localStorage`; mobile in the OS keystore.

## Authorization

- With a token, the acting user is always the token's subject.
- Without one, callers may use anonymous ids only.
- Profile, history and impact endpoints require a token and return only the caller's data.
- Recording a selection on an account's trip requires that account.

## Handling data and secrets

- Secrets come from environment files that git ignores. Never commit one.
- Provider error bodies are logged, not returned. HTTP client request logging is off because URLs can carry keys.
- Inputs are validated and size-limited (text, audio, avatars).
- Trip coordinates and place text are sent to the routing, geocoding, weather, language and speech providers.

## Known gaps

Address these before exposing the service publicly.

| Gap | Risk | Suggested fix |
|---|---|---|
| No rate limiting | Password guessing; provider quota abuse | Limit at the proxy or add middleware |
| Voice, speech and narration endpoints are open | Quota abuse | Require a token or limit per client |
| Other trip endpoints rely on an unguessable trip id | Anyone holding an id can read or surge that trip | Apply the ownership check |
| Anonymous ids are self-asserted | One device could train another's anonymous weights | Issue signed anonymous tokens |
| Weather provider uses plain HTTP | API key visible in transit | Use a plan with HTTPS |
| Web token in `localStorage` | Exposed by any script injection | `HttpOnly` cookie plus CSRF protection |
| No email or phone verification, no password reset | Account squatting, lock-out | Add a verification provider |
| Dependencies are not scanned automatically | Known vulnerabilities go unnoticed | Enable Dependabot and an audit step |
