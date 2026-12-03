# Security policy

## Supported versions

| Version | Supported |
|---|---|
| 3.x | Yes |
| < 3.0 | No |

## Reporting a vulnerability

**Do not open a public issue.** Use GitHub's private vulnerability reporting (repository **Security** tab →
**Report a vulnerability**), or write to Surya Hariharan at **[add a security contact address]**.

Include the affected component, steps to reproduce, impact, and any suggested fix. Do not include real user data or
live secrets.

The owner aims to acknowledge reports within 5 working days and to agree a disclosure timeline once the problem is confirmed.

## If a secret is exposed

Revoke and replace it at the provider first, then remove it from the repository and its history.

Current protections and known gaps are described in [docs/security.md](docs/security.md).
