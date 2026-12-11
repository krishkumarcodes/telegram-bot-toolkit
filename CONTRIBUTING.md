# Contributing to tgkit

Contributions, bug fixes, and documentation improvements are welcome!

## Getting Started

1. Fork [krishkumarcodes/tgkit](https://github.com/krishkumarcodes/tgkit) and clone your fork.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Make your changes in `src/`, `scripts/`, `examples/`, or `docs/`.
4. Run lint, build, and tests before opening a PR:
   ```bash
   npm run lint
   npm run build
   npm test
   ```

## Guidelines

- Keep TypeScript types strict (`no explicit any` unless justified) and add clear comments for beginners.
- Never commit real `.env` files, bot tokens, or secrets.
- Add or update unit tests in `tests/` when changing client, validator, or health-check behavior.
- Open an issue first via GitHub Issues if you plan a large architectural change.
