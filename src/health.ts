import type { TelegramClient } from "./client.js";
import { maskToken, validateWebhookUrl } from "./security.js";
import type { EnvConfig, HealthCheckItem, HealthReport } from "./types.js";

export interface HealthCheckOptions {
  sendTestMessage?: boolean;
}

/**
 * Runs a full diagnostic pass against your configuration and the live Telegram Bot API.
 */
export async function runHealthCheck(
  client: TelegramClient,
  config: EnvConfig,
  options: HealthCheckOptions = {}
): Promise<HealthReport> {
  const items: HealthCheckItem[] = [];

  items.push({
    name: "Token format & masking",
    status: "PASS",
    detail: `Loaded token ${maskToken(config.botToken)}`,
  });

  // 1. Validate bot identity (getMe)
  try {
    const me = await client.getMe();
    const handle = me.username ? `@${me.username}` : "(no username)";
    items.push({
      name: "Bot identity (getMe)",
      status: "PASS",
      detail: `${me.first_name} (${handle}, ID ${me.id})`,
    });
  } catch (err) {
    items.push({
      name: "Bot identity (getMe)",
      status: "FAIL",
      detail: err instanceof Error ? err.message : String(err),
    });
    return summarizeReport(items);
  }

  // 2. Check delivery mode & webhook health
  try {
    const webhook = await client.getWebhookInfo();

    if (config.mode === "webhook") {
      const urlCheck = validateWebhookUrl(webhook.url || config.webhookUrl);
      if (!webhook.url) {
        items.push({
          name: "Webhook configuration",
          status: "FAIL",
          detail: "Mode is 'webhook' but no webhook is set on Telegram. Run `npm run webhook:set`.",
        });
      } else if (!urlCheck.valid) {
        items.push({
          name: "Webhook configuration",
          status: "FAIL",
          detail: urlCheck.error,
        });
      } else if (webhook.last_error_message) {
        items.push({
          name: "Webhook configuration",
          status: "WARN",
          detail: `Active (${webhook.url}), last delivery error: ${webhook.last_error_message}`,
        });
      } else {
        items.push({
          name: "Webhook configuration",
          status: "PASS",
          detail: `Active at ${webhook.url} (pending updates: ${webhook.pending_update_count})`,
        });
      }
    } else if (!config.pollingEnabled) {
      items.push({
        name: "Polling mode",
        status: "WARN",
        detail: "Mode is 'polling' but TELEGRAM_POLLING_ENABLED=false. Run `npm run polling:on` to enable.",
      });
    } else if (webhook.url) {
      items.push({
        name: "Polling mode",
        status: "WARN",
        detail: `Webhook "${webhook.url}" is still active and will block polling. Run \`npm run webhook:delete\`.`,
      });
    } else {
      items.push({
        name: "Polling mode",
        status: "PASS",
        detail: `Polling ready (no conflicting webhook, pending updates: ${webhook.pending_update_count})`,
      });
    }
  } catch (err) {
    items.push({
      name: "Webhook / polling state",
      status: "FAIL",
      detail: err instanceof Error ? err.message : String(err),
    });
  }

  // 3. Check commands
  try {
    const commands = await client.getMyCommands();
    if (commands.length === 0) {
      items.push({
        name: "Slash commands",
        status: "WARN",
        detail: "No commands registered yet. Run `npm run commands:set` to upload commands.json.",
      });
    } else {
      const preview = commands.map((c) => `/${c.command}`).join(", ");
      items.push({
        name: "Slash commands",
        status: "PASS",
        detail: `${commands.length} command(s) registered: ${preview}`,
      });
    }
  } catch (err) {
    items.push({
      name: "Slash commands",
      status: "FAIL",
      detail: err instanceof Error ? err.message : String(err),
    });
  }

  // 4. Check bot profile info
  try {
    const [nameInfo, shortDesc] = await Promise.all([
      client.getMyName(),
      client.getMyShortDescription(),
    ]);
    items.push({
      name: "Bot profile",
      status: "PASS",
      detail: `Name: "${nameInfo.name || "(default)"}", About: "${shortDesc.short_description || "(not set)"}"`,
    });
  } catch (err) {
    items.push({
      name: "Bot profile",
      status: "WARN",
      detail: err instanceof Error ? err.message : String(err),
    });
  }

  // 5. Optional test message verification
  if (options.sendTestMessage) {
    if (!config.testChatId) {
      items.push({
        name: "Test message delivery",
        status: "WARN",
        detail: "Skipped: TELEGRAM_TEST_CHAT_ID is not set in `.env`.",
      });
    } else {
      try {
        const msg = await client.sendMessage(
          config.testChatId,
          "✅ tgkit health check passed! Your bot can send messages."
        );
        items.push({
          name: "Test message delivery",
          status: "PASS",
          detail: `Delivered message #${msg.message_id} to chat ${msg.chat.id}`,
        });
      } catch (err) {
        items.push({
          name: "Test message delivery",
          status: "FAIL",
          detail: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  return summarizeReport(items);
}

function summarizeReport(items: HealthCheckItem[]): HealthReport {
  const passed = items.filter((i) => i.status === "PASS").length;
  const warnings = items.filter((i) => i.status === "WARN").length;
  const failed = items.filter((i) => i.status === "FAIL").length;
  return {
    ok: failed === 0,
    passed,
    warnings,
    failed,
    items,
  };
}

/**
 * Renders a human-readable terminal report for `runHealthCheck`.
 */
export function formatHealthReport(report: HealthReport): string {
  const icon = {
    PASS: "[PASS]",
    WARN: "[WARN]",
    FAIL: "[FAIL]",
  } as const;

  const lines = [
    "",
    "tgkit Health Check Report",
    "──────────────────────────────────────────────────",
    ...report.items.map((item) => `${icon[item.status]} ${item.name}: ${item.detail}`),
    "──────────────────────────────────────────────────",
    `Summary: ${report.passed} passed, ${report.warnings} warning(s), ${report.failed} failed`,
    "",
  ];
  return lines.join("\n");
}
