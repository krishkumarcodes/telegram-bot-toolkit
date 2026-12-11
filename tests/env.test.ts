import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { loadEnvConfig, parseEnvString, updateEnvKeys, writeEnvFile } from "../src/env.js";

test("parseEnvString parses comments, exports, quotes, and inline comments", () => {
  const parsed = parseEnvString(`
# comment line
export TELEGRAM_BOT_TOKEN="123456789:AAExampleTokenValue12345678"
TELEGRAM_MODE=polling # inline note
TELEGRAM_BOT_NAME='My Helper Bot'
EMPTY_KEY=
`);

  assert.equal(parsed.TELEGRAM_BOT_TOKEN, "123456789:AAExampleTokenValue12345678");
  assert.equal(parsed.TELEGRAM_MODE, "polling");
  assert.equal(parsed.TELEGRAM_BOT_NAME, "My Helper Bot");
  assert.equal(parsed.EMPTY_KEY, "");
});

test("writeEnvFile, updateEnvKeys, and loadEnvConfig round-trip cleanly", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tgkit-env-"));
  const envPath = path.join(tmpDir, ".env");

  try {
    writeEnvFile(
      {
        TELEGRAM_BOT_TOKEN: "123456789:AAExampleTokenValue12345678",
        TELEGRAM_MODE: "polling",
        TELEGRAM_POLLING_ENABLED: "true",
        TELEGRAM_BOT_NAME: "Demo Bot",
      },
      envPath
    );

    const cfg1 = loadEnvConfig(envPath);
    assert.equal(cfg1.mode, "polling");
    assert.equal(cfg1.pollingEnabled, true);
    assert.equal(cfg1.botName, "Demo Bot");

    updateEnvKeys(
      {
        TELEGRAM_MODE: "webhook",
        TELEGRAM_POLLING_ENABLED: "false",
        TELEGRAM_WEBHOOK_URL: "https://example.com/hook",
      },
      envPath
    );

    const cfg2 = loadEnvConfig(envPath);
    assert.equal(cfg2.mode, "webhook");
    assert.equal(cfg2.pollingEnabled, false);
    assert.equal(cfg2.webhookUrl, "https://example.com/hook");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
