import express from "express";
import {
  TelegramClient,
  loadEnvConfig,
  maskToken,
  safeEqualSecret,
  type TelegramUpdate,
} from "../src/index.js";

/**
 * Minimal Express Webhook Server with Telegram secret-token verification.
 * Run with: npm run example:webhook
 */
function main(): void {
  const config = loadEnvConfig();
  const client = new TelegramClient(config.botToken);
  const app = express();

  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ ok: true, mode: config.mode, botToken: maskToken(config.botToken) });
  });

  app.post("/webhook", async (req, res) => {
    // Verify Telegram's secret header if TELEGRAM_WEBHOOK_SECRET is configured
    if (config.webhookSecret) {
      const headerSecret = req.header("X-Telegram-Bot-Api-Secret-Token");
      if (!safeEqualSecret(config.webhookSecret, headerSecret)) {
        res.status(401).json({ ok: false, error: "Invalid webhook secret token" });
        return;
      }
    }

    const update = req.body as TelegramUpdate | undefined;
    // Acknowledge quickly so Telegram does not mark delivery as timed out
    res.sendStatus(200);

    const msg = update?.message;
    if (!msg?.text) {
      return;
    }

    try {
      await client.sendMessage(msg.chat.id, `Webhook received: ${msg.text}`);
    } catch (err) {
      console.error("[webhook-server] Failed to reply:", err instanceof Error ? err.message : err);
    }
  });

  app.listen(config.port, () => {
    console.log(`[webhook-server] Listening on port ${config.port}`);
    console.log(`[webhook-server] POST /webhook | GET /health`);
  });
}

main();
