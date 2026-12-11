#!/usr/bin/env node
import { TelegramClient } from "./client.js";
import { loadCommandsFile } from "./commands.js";
import { loadEnvConfig, updateEnvKeys } from "./env.js";
import { formatHealthReport, runHealthCheck } from "./health.js";
import { disablePollingMode, enablePollingMode } from "./polling.js";
import { generateWebhookSecret, maskToken, validateWebhookUrl } from "./security.js";
import { runSetupWizard } from "./wizard.js";

function printHelp(): void {
  console.log(`
tgkit — Telegram Bot API Configuration CLI

Usage:
  tgkit setup                                Interactive setup wizard (.env)
  tgkit validate                             Validate bot token and show bot identity
  tgkit check [--send-test]                  Run full health check report

  tgkit webhook set [url] [--secret <tok>]   Set HTTPS webhook URL
  tgkit webhook info                         Show current webhook configuration
  tgkit webhook delete [--drop-pending]      Delete active webhook

  tgkit polling on [--drop-pending]          Enable polling mode & clear active webhook
  tgkit polling off                          Disable polling mode
  tgkit polling status                       Show current polling vs webhook mode

  tgkit commands set [file]                  Register commands from commands.json
  tgkit commands list                        List currently registered commands
  tgkit commands delete                      Delete all bot commands

  tgkit profile get                          Show bot name & descriptions
  tgkit profile set [--name ...] [--short ...] [--description ...]

  tgkit test-message [chatId] [text]         Send a test message to verify delivery
`);
}

function getFlagValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx !== -1 && idx + 1 < args.length) {
    return args[idx + 1];
  }
  return undefined;
}

function getPositionalArgs(args: string[], flagsWithValues: string[]): string[] {
  const result: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const token = args[i]!;
    if (flagsWithValues.includes(token)) {
      i++;
      continue;
    }
    if (token.startsWith("--")) {
      continue;
    }
    result.push(token);
  }
  return result;
}

async function main(): Promise<void> {
  const [, , command = "--help", ...rest] = process.argv;

  if (command === "--help" || command === "-h" || command === "help") {
    printHelp();
    return;
  }

  if (command === "setup") {
    await runSetupWizard();
    return;
  }

  const config = loadEnvConfig();
  const client = new TelegramClient(config.botToken);

  switch (command) {
    case "validate": {
      const me = await client.getMe();
      console.log(`Token valid (${maskToken(config.botToken)})`);
      console.log(`  Name     : ${me.first_name}`);
      console.log(`  Username : ${me.username ? `@${me.username}` : "(not set)"}`);
      console.log(`  Bot ID   : ${me.id}`);
      console.log(`  Groups   : ${me.can_join_groups ? "allowed" : "disabled"}`);
      return;
    }

    case "check": {
      const sendTest = rest.includes("--send-test");
      const report = await runHealthCheck(client, config, { sendTestMessage: sendTest });
      console.log(formatHealthReport(report));
      if (!report.ok) {
        process.exitCode = 1;
      }
      return;
    }

    case "webhook": {
      const [sub = "info", ...subArgs] = rest;
      if (sub === "info") {
        const info = await client.getWebhookInfo();
        console.log("Webhook Info:");
        console.log(`  URL             : ${info.url || "(none)"}`);
        console.log(`  Pending updates : ${info.pending_update_count}`);
        console.log(`  Last error      : ${info.last_error_message ?? "(none)"}`);
        return;
      }

      if (sub === "set") {
        const pos = getPositionalArgs(subArgs, ["--secret"]);
        const targetUrl = pos[0] ?? config.webhookUrl;
        const urlCheck = validateWebhookUrl(targetUrl);
        if (!urlCheck.valid) {
          throw new Error(urlCheck.error);
        }

        const secretFlag = getFlagValue(subArgs, "--secret");
        const secret = secretFlag ?? config.webhookSecret ?? generateWebhookSecret();
        const dropPending = subArgs.includes("--drop-pending");

        await client.setWebhook({
          url: urlCheck.url,
          secretToken: secret,
          dropPendingUpdates: dropPending,
        });

        updateEnvKeys({
          TELEGRAM_MODE: "webhook",
          TELEGRAM_POLLING_ENABLED: "false",
          TELEGRAM_WEBHOOK_URL: urlCheck.url,
          TELEGRAM_WEBHOOK_SECRET: secret,
        });

        console.log(`[OK] Webhook set to ${urlCheck.url}`);
        console.log(`[OK] Secret token configured (${maskToken(secret)}) and saved to .env`);
        return;
      }

      if (sub === "delete") {
        const dropPending = subArgs.includes("--drop-pending");
        await client.deleteWebhook(dropPending);
        console.log(`[OK] Webhook deleted${dropPending ? " (pending updates dropped)" : ""}.`);
        return;
      }

      throw new Error(`Unknown webhook subcommand "${sub}". Use: set | info | delete`);
    }

    case "polling": {
      const [sub = "status", ...subArgs] = rest;
      if (sub === "on") {
        const dropPending = subArgs.includes("--drop-pending");
        await enablePollingMode(client, { dropPendingUpdates: dropPending });
        console.log("[OK] Polling mode enabled (active webhook cleared and .env updated).");
        return;
      }
      if (sub === "off") {
        disablePollingMode();
        console.log("[OK] Polling mode turned OFF in .env.");
        return;
      }
      if (sub === "status") {
        const info = await client.getWebhookInfo();
        console.log(`Mode            : ${config.mode}`);
        console.log(`Polling enabled : ${config.pollingEnabled}`);
        console.log(`Active webhook  : ${info.url || "(none)"}`);
        return;
      }
      throw new Error(`Unknown polling subcommand "${sub}". Use: on | off | status`);
    }

    case "commands": {
      const [sub = "list", ...subArgs] = rest;
      if (sub === "list") {
        const commands = await client.getMyCommands();
        if (commands.length === 0) {
          console.log("No slash commands registered.");
          return;
        }
        console.log("Registered commands:");
        for (const cmd of commands) {
          console.log(`  /${cmd.command.padEnd(18)} ${cmd.description}`);
        }
        return;
      }

      if (sub === "set") {
        const filePath = subArgs[0] ?? config.commandsFile;
        const commands = loadCommandsFile(filePath);
        await client.setMyCommands(commands);
        console.log(`[OK] Uploaded ${commands.length} command(s) from ${filePath}.`);
        return;
      }

      if (sub === "delete") {
        await client.deleteMyCommands();
        console.log("[OK] Deleted all bot commands.");
        return;
      }

      throw new Error(`Unknown commands subcommand "${sub}". Use: set | list | delete`);
    }

    case "profile": {
      const [sub = "get", ...subArgs] = rest;
      if (sub === "get") {
        const [name, shortDesc, desc] = await Promise.all([
          client.getMyName(),
          client.getMyShortDescription(),
          client.getMyDescription(),
        ]);
        console.log("Bot Profile:");
        console.log(`  Name              : ${name.name || "(default)"}`);
        console.log(`  Short description : ${shortDesc.short_description || "(not set)"}`);
        console.log(`  Description       : ${desc.description || "(not set)"}`);
        return;
      }

      if (sub === "set") {
        const name = getFlagValue(subArgs, "--name") ?? config.botName;
        const shortDesc = getFlagValue(subArgs, "--short") ?? config.botShortDescription;
        const desc = getFlagValue(subArgs, "--description") ?? config.botDescription;

        if (!name && !shortDesc && !desc) {
          throw new Error(
            "Provide at least one profile option (--name, --short, --description) or set TELEGRAM_BOT_* in .env."
          );
        }

        if (name) {
          await client.setMyName(name);
          console.log(`[OK] Updated bot name to "${name}"`);
        }
        if (shortDesc) {
          await client.setMyShortDescription(shortDesc);
          console.log("[OK] Updated short description");
        }
        if (desc) {
          await client.setMyDescription(desc);
          console.log("[OK] Updated full description");
        }
        return;
      }

      throw new Error(`Unknown profile subcommand "${sub}". Use: get | set`);
    }

    case "test-message": {
      const pos = getPositionalArgs(rest, ["--chat-id", "--text"]);
      const chatId = getFlagValue(rest, "--chat-id") ?? pos[0] ?? config.testChatId;
      const text =
        getFlagValue(rest, "--text") ??
        (pos.length > 1 ? pos.slice(1).join(" ") : "✅ Hello from tgkit! Your Telegram bot works.");

      if (!chatId) {
        throw new Error(
          "No chat ID supplied. Run `npm run test-message -- 123456789` or set TELEGRAM_TEST_CHAT_ID in .env."
        );
      }

      const msg = await client.sendMessage(chatId, text);
      console.log(`[OK] Sent message #${msg.message_id} to chat ${msg.chat.id}`);
      return;
    }

    default:
      throw new Error(`Unknown command "${command}". Run \`tgkit --help\` to see available commands.`);
  }
}

main().catch((err) => {
  console.error(`\n[ERROR] ${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
