<div align="center" id="top">
  <img src="./docs/logo.svg" width="84" height="84" alt="tgkit Logo" />

  <h1>tgkit</h1>
  <p><strong>Set up, validate, and test any Telegram bot in minutes.</strong></p>

  <p>
    <a href="./LICENSE">
      <img src="https://img.shields.io/badge/License-MIT-38BDF8?style=flat-square&labelColor=0D1117" alt="MIT License" />
    </a>
    <img src="https://img.shields.io/badge/Node.js-20%2B-38BDF8?style=flat-square&logo=node.js&logoColor=38BDF8&labelColor=0D1117" alt="Node.js 20+" />
    <a href="https://github.com/krishkumarcodes/tgkit/actions/workflows/ci.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/krishkumarcodes/tgkit/ci.yml?branch=main&style=flat-square&label=Build&color=38BDF8&labelColor=0D1117" alt="Build Status" />
    </a>
    <a href="https://github.com/krishkumarcodes/tgkit">
      <img src="https://img.shields.io/github/stars/krishkumarcodes/tgkit?style=flat-square&color=38BDF8&labelColor=0D1117&logo=github" alt="GitHub Stars" />
    </a>
  </p>

  <p>
    <a href="#quick-start">Quick Start</a> •
    <a href="#setup-guide">BotFather Guide</a> •
    <a href="#commands">Commands</a> •
    <a href="#examples">Examples</a> •
    <a href="#security">Security</a>
  </p>
</div>

---

## 💡 What It Is

**tgkit** is a lightweight TypeScript CLI and toolkit for the official **Telegram Bot API**. Instead of juggling raw `curl` calls and guesswork, clone `tgkit`, add your token, and configure your bot with clean commands and plain-English checks.

---

## ✨ Features

- **🧙 Interactive Setup Wizard:** Walks you through your token, checks `getMe`, chooses polling or webhook, and saves `.env`.
- **🪪 Token Validator:** Displays bot name, `@username`, ID, and capabilities while masking secrets (`1234...abcd`).
- **🔗 Webhook Manager:** Set, inspect, and delete HTTPS webhooks with `secret_token` header protection.
- **🔄 Polling Mode Switch:** Toggle polling cleanly (`polling:on` clears conflicting webhooks automatically).
- **📋 Command Menu Sync:** Upload, list, or wipe slash commands straight from `commands.json`.
- **🖼️ Bot Profile Editor:** Set display name, short bio, and full description from the terminal.
- **📨 Test Message & Health Check:** Verify delivery to any chat ID and run a full PASS/WARN/FAIL report.
- **⚡ Built-in Resilience:** Friendly error messages, automatic `429 retry_after` waits, and backoff retries on transient failures.

---

<a id="quick-start"></a>
## 🚀 Quick Start

Get your bot verified in **3 steps**:

### 1. Clone and install
```bash
git clone https://github.com/krishkumarcodes/tgkit.git
cd tgkit
npm install
```

### 2. Run the setup wizard
```bash
npm run setup
```

### 3. Run the health check
```bash
npm run check
```

---

<a id="setup-guide"></a>
## 🤖 Setup Guide (Get a Bot Token)

1. Open Telegram and search for **`@BotFather`** (verified blue check).
2. Send **`/newbot`** and follow the prompts to choose a name and `@username`.
3. Copy the token (`123456789:AAH...`).
4. Paste it when `npm run setup` prompts you (or copy `.env.example` to `.env` and fill in `TELEGRAM_BOT_TOKEN`).

---

<a id="commands"></a>
## ⌨️ Commands

| Command | Description |
|:--------|:------------|
| `npm run setup` | Interactive wizard to test your token and save `.env` |
| `npm run validate` | Validate `TELEGRAM_BOT_TOKEN` with `getMe` |
| `npm run check` | Run all health checks and print a pass/fail report |
| `npm run webhook:set` | Register `TELEGRAM_WEBHOOK_URL` (requires `https://`) |
| `npm run webhook:info` | Show active webhook URL, pending count, and last error |
| `npm run webhook:delete` | Remove active webhook (add `-- --drop-pending` to clear queue) |
| `npm run polling:on` | Enable polling mode and remove any active webhook |
| `npm run polling:off` | Switch `.env` polling flag off |
| `npm run commands:set` | Upload slash commands from `commands.json` |
| `npm run commands:list` | List currently registered bot commands |
| `npm run commands:delete` | Remove all registered bot commands |
| `npm run profile:get` | Inspect current bot name and descriptions |
| `npm run profile:set` | Update bot name, short description, or bio from `.env` or flags |
| `npm run test-message` | Send a test message (`npm run test-message -- <chat_id>`) |

---

## 🔄 Webhook vs. Polling

Telegram supports two ways for your bot to receive updates:

- **Polling (`getUpdates`):** Your app asks Telegram for new messages repeatedly. Great for local testing, home scripts, and learning — no domain or SSL needed.
- **Webhook (`setWebhook`):** Telegram sends an `HTTPS POST` straight to your server as soon as a user types. Best for production hosting.

> **Note:** Telegram rejects plain `http://` webhooks and blocks `getUpdates` (`409 Conflict`) while a webhook is active. `tgkit` validates HTTPS up front and clears old webhooks when you switch to polling.

---

<a id="examples"></a>
## 📦 Examples

### Minimal Echo Bot (Polling)
```bash
npm run polling:on
npm run example:echo
```
See [`examples/echo-bot.ts`](./examples/echo-bot.ts) for a clean long-polling starter with `/start`, `/help`, `/status`, and `Ctrl+C` shutdown.

### Webhook Server (Express)
```bash
npm run webhook:set -- https://your-domain.com/webhook
npm run example:webhook
```
See [`examples/webhook-server.ts`](./examples/webhook-server.ts) for an Express server listening on `POST /webhook` and verifying `X-Telegram-Bot-Api-Secret-Token` with `crypto.timingSafeEqual`.

---

## 🗂️ Project Structure

```text
tgkit/
├── src/                  # Core client, env loader, validators, health check & CLI
├── scripts/              # Interactive setup wizard script
├── examples/             # Polling echo bot & Express webhook server
├── docs/                 # Bot API guide & SVG logo
├── tests/                # Unit tests (node:test)
├── commands.example.json # Starter slash commands template
└── .env.example          # Starter environment variables
```

---

<a id="security"></a>
## 🔒 Security

- **Masked Output:** Tokens are always masked (`1234...abcd`) in terminal logs and reports.
- **Error Scrubbing:** Any accidental token occurrence is stripped from error strings before printing.
- **Secret Isolation:** `.env` and `.env.*` are git-ignored, and the wizard saves `.env` with `0o600` permissions.
- **Strict Input Checks:** Validates bot token structure, strict `https://` webhooks, secret token headers, command rules, and chat IDs before sending requests.

Read more in [`SECURITY.md`](./SECURITY.md).

---

## ❓ FAQ

**How do I find my numeric chat ID for `npm run test-message`?**
Start your bot with `npm run example:echo`, message your bot on Telegram, or check `@userinfobot` on Telegram to get your numeric ID.

**Why did `webhook:set` fail on `http://localhost`?**
Telegram requires `https://` for all webhooks. Use polling (`npm run polling:on`) locally, or expose localhost through an HTTPS tunnel during webhook testing.

**Why did `test-message` return `403 Forbidden` or `chat not found`?**
Telegram bots cannot message a user first. Open your bot in Telegram and tap **Start** first.

---

## 🤝 Contributing

Contributions are welcome! Check [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md), then run `npm run lint && npm run build && npm test`.

---

## 📄 License

[MIT](./LICENSE) © 2026 krcodes · Maintained by [@krishkumarcodes](https://github.com/krishkumarcodes)
