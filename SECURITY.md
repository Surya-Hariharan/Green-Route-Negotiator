# 🔒 Security policy

## Supported versions

| Version | Supported |
|---|---|
| 3.x | ✅ |
| < 3.0 | ❌ |

## Reporting a vulnerability

**Do not open a public issue with the details.** Use GitHub's private vulnerability reporting: repository **Security**
tab → **Report a vulnerability**. If that button is not shown, open an issue that only asks the owner for a private
channel, without describing the problem.

Include the affected component, steps to reproduce, impact, and any suggested fix. Do not include real user data or
live secrets.

The owner aims to acknowledge reports within 5 working days and to agree a disclosure timeline once the problem is
confirmed.

## If a secret is exposed

Revoke and replace it at the provider first, then remove it from the repository and its history.

Current protections and known gaps are described in [docs/security.md](docs/security.md).
