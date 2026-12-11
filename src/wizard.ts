import path from "node:path";
import { stdin as input, stdout as output } from "node:process";
import readline from "node:readline/promises";
import { TelegramClient } from "./client.js";
import { loadCommandsFile } from "./commands.js";
import { readEnvFile, writeEnvFile } from "./env.js";
import {
  generateWebhookSecret,
  maskToken,
  validateBotToken,
  validateChatId,
  validateWebhookUrl,
} from "./security.js";
import type { BotMode } from "./types.js";

/**
 * Interactive setup wizard that guides beginners from a BotFather token to a working `.env`.
 */
export async function runSetupWizard(envPath = path.resolve(process.cwd(), ".env")): Promise<void> {
  const rl = readline.createInterface({ input, output });

  try {
    console.log("");
    console.log("tgkit — Interactive Bot Setup Wizard");
    console.log("──────────────────────────────────────────────────");
    console.log("Need a token? Open @BotFather in Telegram and run /newbot.\n");

    const existing = readEnvFile(envPath);
    const existingMasked = existing.TELEGRAM_BOT_TOKEN ? maskToken(existing.TELEGRAM_BOT_TOKEN) : "";

    let validToken = "";
    let client: TelegramClient | undefined;

    while (!client) {
      const prompt = existingMasked
        ? `Enter Bot Token [press Enter to reuse ${existingMasked}]: `
        : "Enter Bot Token: ";

      const answer = (await rl.question(prompt)).trim();
      const candidate = answer || existing.TELEGRAM_BOT_TOKEN || "";

      const check = validateBotToken(candidate);
      if (!check.valid) {
        console.log(`\n[!] ${check.error}\n`);
        continue;
      }

      const tempClient = new TelegramClient(check.token);
      try {
        process.stdout.write("Checking token with Telegram (getMe)... ");
        const me = await tempClient.getMe();
        console.log(`OK! Connected to ${me.first_name} (@${me.username ?? "no_username"}, ID: ${me.id})\n`);
        validToken = check.token;
        client = tempClient;
      } catch (err) {
        console.log("FAILED.");
        console.log(`[!] ${err instanceof Error ? err.message : String(err)}\n`);
      }
    }

    const modeAnswer = (
      await rl.question("Choose update mode — (1) Polling [local/simple] or (2) Webhook [HTTPS production] [1]: ")
    ).trim();

    let mode: BotMode = "polling";
    let pollingEnabled = "true";
    let webhookUrl = existing.TELEGRAM_WEBHOOK_URL ?? "";
    let webhookSecret = existing.TELEGRAM_WEBHOOK_SECRET ?? "";

    if (modeAnswer === "2" || modeAnswer.toLowerCase() === "webhook") {
      mode = "webhook";
      pollingEnabled = "false";

      while (true) {
        const urlPrompt = webhookUrl
          ? `Enter HTTPS webhook URL [${webhookUrl}]: `
          : "Enter HTTPS webhook URL (e.g. https://your-domain.com/webhook): ";
        const rawUrl = (await rl.question(urlPrompt)).trim() || webhookUrl;
        const urlCheck = validateWebhookUrl(rawUrl);
        if (!urlCheck.valid) {
          console.log(`\n[!] ${urlCheck.error}\n`);
          continue;
        }
        webhookUrl = urlCheck.url;
        break;
      }

      const secretAnswer = (
        await rl.question("Webhook secret token (press Enter to auto-generate one): ")
      ).trim();
      webhookSecret = secretAnswer || webhookSecret || generateWebhookSecret();

      const applyNow = (await rl.question("Register this webhook with Telegram now? [Y/n]: ")).trim().toLowerCase();
      if (applyNow === "" || applyNow === "y" || applyNow === "yes") {
        await client.setWebhook({ url: webhookUrl, secretToken: webhookSecret });
        console.log(`[OK] Webhook set to ${webhookUrl}`);
      }
    } else {
      const clearWebhook = (await rl.question("Ensure no old webhook blocks polling? [Y/n]: "))
        .trim()
        .toLowerCase();
      if (clearWebhook === "" || clearWebhook === "y" || clearWebhook === "yes") {
        await client.deleteWebhook(false);
        console.log("[OK] Polling mode ready (any previous webhook cleared).");
      }
    }

    const syncCommands = (await rl.question("Upload slash commands from commands.json now? [y/N]: "))
      .trim()
      .toLowerCase();
    if (syncCommands === "y" || syncCommands === "yes") {
      try {
        const commands = loadCommandsFile("commands.json");
        await client.setMyCommands(commands);
        console.log(`[OK] Registered ${commands.length} command(s) from commands.json.`);
      } catch (err) {
        console.log(`[WARN] Could not upload commands: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    let testChatId = existing.TELEGRAM_TEST_CHAT_ID ?? "";
    const chatAnswer = (
      await rl.question(
        testChatId
          ? `Optional test Chat ID [${testChatId}] (press Enter to keep/skip): `
          : "Optional test Chat ID for health checks (press Enter to skip): "
      )
    ).trim();

    if (chatAnswer) {
      const chatCheck = validateChatId(chatAnswer);
      if (chatCheck.valid) {
        testChatId = chatCheck.chatId;
      } else {
        console.log(`[WARN] ${chatCheck.error} Skipping test chat ID.`);
      }
    }

    writeEnvFile(
      {
        TELEGRAM_BOT_TOKEN: validToken,
        TELEGRAM_MODE: mode,
        TELEGRAM_POLLING_ENABLED: pollingEnabled,
        TELEGRAM_WEBHOOK_URL: webhookUrl || "https://example.com/webhook",
        TELEGRAM_WEBHOOK_SECRET: webhookSecret || "",
        PORT: existing.PORT ?? "3000",
        TELEGRAM_TEST_CHAT_ID: testChatId,
        TELEGRAM_COMMANDS_FILE: existing.TELEGRAM_COMMANDS_FILE ?? "commands.json",
      },
      envPath
    );

    console.log("");
    console.log(`[OK] Saved configuration to ${envPath} (token stored safely outside git).`);
    console.log(`[OK] Token mask: ${maskToken(validToken)}`);
    console.log("Next step: run `npm run check` to verify everything!");
    console.log("");
  } finally {
    rl.close();
  }
}
