# Security Policy

## Reporting a Vulnerability

Please **do not** open a public issue for sensitive security vulnerabilities.

Instead, report security issues privately through GitHub Security Advisories on this repository:

- https://github.com/krishkumarcodes/tgkit/security/advisories/new

Maintainer handle: **@krishkumarcodes**

## Security Practices Built Into tgkit

- Bot tokens are validated locally before API calls and masked (`1234...abcd`) in logs and health reports.
- Error handlers scrub raw token values from error strings so secrets are not printed in stack traces.
- `.env` files are excluded via `.gitignore` and written with `0o600` permissions by the setup wizard.
- Telegram webhooks strictly require HTTPS URLs and support `X-Telegram-Bot-Api-Secret-Token` validation using constant-time `crypto.timingSafeEqual`.
