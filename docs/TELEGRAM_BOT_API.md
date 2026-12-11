# Telegram Bot API Reference & Setup Guide

## 1. Getting Your Token from @BotFather

1. Open Telegram and search for **`@BotFather`** (verified with a blue check badge).
2. Send `/newbot`.
3. Pick a display name (e.g. `My Awesome Bot`) and a username ending in `bot` (e.g. `my_awesome_kit_bot`).
4. Copy the token (`123456789:AAH...`) and keep it strictly private.

---

## 2. Polling vs. Webhook

| Mode | How it works | Best for |
|:-----|:-------------|:---------|
| **Polling** (`getUpdates`) | Your script repeatedly asks Telegram for new messages | Local development, scripts, devices without a public domain |
| **Webhook** (`setWebhook`) | Telegram pushes an HTTPS POST to your server whenever an update arrives | Production deployments on cloud hosts or reverse proxies |

> **Important:** Telegram does not allow polling and webhooks at the same time. Calling `getUpdates` while a webhook is active throws `409 Conflict`. Use `npm run polling:on` or `npm run webhook:delete` before switching back to polling.

---

## 3. Webhook Secret Verification

When configuring a webhook via `npm run webhook:set`, `tgkit` passes `secret_token` to Telegram. Telegram then attaches that value in the HTTP header:

```text
X-Telegram-Bot-Api-Secret-Token
```

Always compare this header using constant-time comparison (`safeEqualSecret`) before processing incoming updates. See [`examples/webhook-server.ts`](../examples/webhook-server.ts).

---

## 4. Common Errors

| Code | Meaning | Fix |
|:-----|:--------|:----|
| `401` | Invalid or revoked bot token | Regenerate in `@BotFather` with `/revoke` and run `npm run setup` |
| `403` | Bot cannot message user | Send `/start` to your bot in Telegram first |
| `409` | Webhook blocks polling (`getUpdates`) | Run `npm run webhook:delete` or `npm run polling:on` |
| `429` | Rate limit (`retry_after`) | Handled automatically by `TelegramClient` backoff retries |
