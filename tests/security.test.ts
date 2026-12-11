import assert from "node:assert/strict";
import test from "node:test";
import {
  generateWebhookSecret,
  maskToken,
  safeEqualSecret,
  scrubSecrets,
  validateBotToken,
  validateChatId,
  validateCommands,
  validateSecretToken,
  validateWebhookUrl,
} from "../src/security.js";

test("maskToken masks standard tokens as first4...last4", () => {
  assert.equal(maskToken("123456789:AABBCCDDEEFFGGHHIIJJabcd"), "1234...abcd");
  assert.equal(maskToken("short"), "****");
  assert.equal(maskToken(""), "(missing)");
});

test("scrubSecrets hides sensitive tokens inside error text", () => {
  const token = "123456789:SecretValue1234567890abcd";
  const dirty = `Request to https://api.telegram.org/bot${token}/getMe failed`;
  const clean = scrubSecrets(dirty, [token]);
  assert.equal(clean.includes(token), false);
  assert.equal(clean.includes("1234...abcd"), true);
});

test("validateBotToken accepts valid tokens and rejects malformed ones", () => {
  const valid = validateBotToken("123456789:AABBccddEEFFggHH1122334455");
  assert.equal(valid.valid, true);

  const missing = validateBotToken("");
  assert.equal(missing.valid, false);

  const badFormat = validateBotToken("not-a-valid-token");
  assert.equal(badFormat.valid, false);
});

test("validateWebhookUrl requires strict HTTPS URLs", () => {
  const httpsCheck = validateWebhookUrl("https://bot.example.com/webhook");
  assert.equal(httpsCheck.valid, true);

  const httpCheck = validateWebhookUrl("http://bot.example.com/webhook");
  assert.equal(httpCheck.valid, false);
  if (!httpCheck.valid) {
    assert.match(httpCheck.error, /HTTPS/i);
  }

  const invalid = validateWebhookUrl("not a url");
  assert.equal(invalid.valid, false);
});

test("validateSecretToken and safeEqualSecret validate webhook headers", () => {
  const secret = generateWebhookSecret();
  const check = validateSecretToken(secret);
  assert.equal(check.valid, true);

  assert.equal(safeEqualSecret(secret, secret), true);
  assert.equal(safeEqualSecret(secret, "wrong-secret"), false);
  assert.equal(safeEqualSecret(secret, undefined), false);

  const badSecret = validateSecretToken("bad secret with spaces!");
  assert.equal(badSecret.valid, false);
});

test("validateCommands normalizes commands and catches duplicates/invalid formats", () => {
  const ok = validateCommands([
    { command: "/Start", description: "Start the bot cleanly" },
    { command: "help", description: "Show usage tips" },
  ]);
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.commands[0]?.command, "start");
  }

  const dup = validateCommands([
    { command: "start", description: "First" },
    { command: "start", description: "Duplicate" },
  ]);
  assert.equal(dup.valid, false);

  const shortDesc = validateCommands([{ command: "ok", description: "ab" }]);
  assert.equal(shortDesc.valid, false);
});

test("validateChatId accepts numeric IDs and @usernames", () => {
  assert.equal(validateChatId("123456789").valid, true);
  assert.equal(validateChatId("-1001234567890").valid, true);
  assert.equal(validateChatId("@mychannel").valid, true);
  assert.equal(validateChatId("abc").valid, false);
});
