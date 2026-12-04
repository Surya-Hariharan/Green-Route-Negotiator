# 🤝 Contributing

Thanks for helping. This project is owned and maintained by Surya Hariharan. By taking part you agree to the
[Code of Conduct](CODE_OF_CONDUCT.md).

## Getting started

1. Fork and clone.
2. Set up the app you are changing: [docs/development.md](docs/development.md). Demo mode needs no API keys.
3. For anything large, open an issue first.

## Pull request checklist

- [ ] One focused change, branched from `main`
- [ ] Follows the [naming conventions](docs/development.md#naming-conventions)
- [ ] Matching page in [`docs/`](docs/README.md) and the `Unreleased` section of [CHANGELOG.md](CHANGELOG.md) updated
- [ ] `node scripts/check.mjs` passes
- [ ] Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/)
- [ ] Description says what changed, why, and **how you verified it** (there is no automated test suite)
- [ ] Screenshots for UI changes, using made-up data

## Project rules worth knowing

- **Rules decide, models narrate.** Only `backend/app/core/coordinator.py` picks a winner.
- **Don't present invented data as real.** Anything simulated is labelled, and invented data stays behind `DEMO_MODE`.
- **Real-world figures belong in rate cards**, with a source, not in code.
- **API changes** update `schemas.py`, both clients' types and [docs/api.md](docs/api.md) together.
- **Schema changes** need a migration.

## Reporting bugs

Include steps to reproduce, what you expected, what happened, and your environment. Remove keys, tokens and personal
data from logs. Security problems go through [SECURITY.md](SECURITY.md), not public issues.

## Licensing

Contributions are accepted under the [Apache License 2.0](LICENSE), as described in section 5 of the license. Only
submit work you have the right to contribute.
