import assert from "node:assert/strict";
import test from "node:test";
import { TelegramClient } from "../src/client.js";
import { formatHealthReport, runHealthCheck } from "../src/health.js";
import type { EnvConfig } from "../src/types.js";

const TEST_TOKEN = "123456789:AABBccddEEFFggHH11223344abcd";

function makeMockClient(responses: Record<string, unknown>): TelegramClient {
  return new TelegramClient(TEST_TOKEN, {
    maxRetries: 0,
    fetchImpl: (async (url: string | URL | Request) => {
      const method = String(url).split("/").pop() ?? "";
      const result = responses[method];
      return new Response(JSON.stringify({ ok: true, result }), { status: 200 });
    }) as typeof fetch,
  });
}

test("runHealthCheck reports PASS when polling and commands are healthy", async () => {
  const client = makeMockClient({
    getMe: { id: 123456789, is_bot: true, first_name: "KitBot", username: "kit_bot" },
    getWebhookInfo: { url: "", has_custom_certificate: false, pending_update_count: 0 },
    getMyCommands: [{ command: "start", description: "Start bot" }],
    getMyName: { name: "KitBot" },
    getMyShortDescription: { short_description: "Helpful bot" },
  });

  const config: EnvConfig = {
    botToken: TEST_TOKEN,
    mode: "polling",
    pollingEnabled: true,
    port: 3000,
    commandsFile: "commands.json",
  };

  const report = await runHealthCheck(client, config);
  assert.equal(report.ok, true);
  assert.equal(report.failed, 0);
  assert.equal(report.warnings, 0);

  const formatted = formatHealthReport(report);
  assert.match(formatted, /\[PASS\] Bot identity/);
  assert.equal(formatted.includes(TEST_TOKEN), false);
});

test("runHealthCheck flags FAIL when webhook mode has no registered webhook", async () => {
  const client = makeMockClient({
    getMe: { id: 123456789, is_bot: true, first_name: "KitBot", username: "kit_bot" },
    getWebhookInfo: { url: "", has_custom_certificate: false, pending_update_count: 0 },
    getMyCommands: [],
    getMyName: { name: "KitBot" },
    getMyShortDescription: { short_description: "" },
  });

  const config: EnvConfig = {
    botToken: TEST_TOKEN,
    mode: "webhook",
    pollingEnabled: false,
    webhookUrl: "https://bot.example.com/webhook",
    port: 3000,
    commandsFile: "commands.json",
  };

  const report = await runHealthCheck(client, config);
  assert.equal(report.ok, false);
  assert.equal(report.failed, 1);
  assert.equal(report.warnings, 1);
});
