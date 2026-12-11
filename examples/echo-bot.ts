import { TelegramClient, loadEnvConfig, maskToken, startPollingLoop } from "../src/index.js";

/**
 * Minimal Echo Bot using long polling (`getUpdates`).
 * Run with: npm run example:echo
 */
async function main(): Promise<void> {
  const config = loadEnvConfig();
  if (!config.pollingEnabled) {
    throw new Error("Polling is disabled in .env. Run `npm run polling:on` before starting the echo bot.");
  }

  const client = new TelegramClient(config.botToken);
  const me = await client.getMe();

  console.log(`[echo-bot] Running @${me.username ?? me.first_name} (token ${maskToken(config.botToken)})`);
  console.log("[echo-bot] Send a message to your bot on Telegram. Press Ctrl+C to stop.");

  const controller = new AbortController();
  process.on("SIGINT", () => {
    console.log("\n[echo-bot] Shutting down...");
    controller.abort();
  });

  await startPollingLoop(
    client,
    async (update) => {
      const msg = update.message;
      if (!msg?.text) {
        return;
      }

      const text = msg.text.trim();
      if (text === "/start") {
        await client.sendMessage(msg.chat.id, "Hello! Send me any text and I will echo it back.");
        return;
      }
      if (text === "/help") {
        await client.sendMessage(msg.chat.id, "Available commands:\n/start - Welcome\n/help - Help\n/status - Bot status");
        return;
      }
      if (text === "/status") {
        await client.sendMessage(msg.chat.id, "Status: online via tgkit polling!");
        return;
      }

      await client.sendMessage(msg.chat.id, `Echo: ${text}`);
    },
    { signal: controller.signal }
  );
}

main().catch((err) => {
  console.error(`[echo-bot] Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
