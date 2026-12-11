import assert from "node:assert/strict";
import test from "node:test";
import { TelegramApiError, TelegramClient } from "../src/client.js";

const TEST_TOKEN = "123456789:AABBccddEEFFggHH11223344abcd";

test("TelegramClient.getMe returns bot profile on 200 OK", async () => {
  const client = new TelegramClient(TEST_TOKEN, {
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          ok: true,
          result: { id: 123456789, is_bot: true, first_name: "DemoBot", username: "demo_bot" },
        }),
        { status: 200 }
      )) as typeof fetch,
  });

  const me = await client.getMe();
  assert.equal(me.id, 123456789);
  assert.equal(me.username, "demo_bot");
});

test("TelegramClient retries on 429 rate-limit and succeeds", async () => {
  let calls = 0;
  const client = new TelegramClient(TEST_TOKEN, {
    maxRetries: 2,
    baseRetryDelayMs: 5,
    fetchImpl: (async () => {
      calls++;
      if (calls === 1) {
        return new Response(
          JSON.stringify({
            ok: false,
            error_code: 429,
            description: "Too Many Requests: retry after 0",
            parameters: { retry_after: 0 },
          }),
          { status: 429 }
        );
      }
      return new Response(JSON.stringify({ ok: true, result: true }), { status: 200 });
    }) as typeof fetch,
  });

  const ok = await client.deleteWebhook(false);
  assert.equal(ok, true);
  assert.equal(calls, 2);
});

test("TelegramClient scrubs raw token and humanizes 401 errors", async () => {
  const client = new TelegramClient(TEST_TOKEN, {
    maxRetries: 0,
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          ok: false,
          error_code: 401,
          description: `Unauthorized for token ${TEST_TOKEN}`,
        }),
        { status: 401 }
      )) as typeof fetch,
  });

  await assert.rejects(
    () => client.getMe(),
    (err: unknown) => {
      assert.ok(err instanceof TelegramApiError);
      assert.equal(err.statusCode, 401);
      assert.equal(err.message.includes(TEST_TOKEN), false);
      assert.match(err.message, /BotFather/i);
      return true;
    }
  );
});

test("TelegramClient.setWebhook rejects plain HTTP URLs before making network call", async () => {
  let called = false;
  const client = new TelegramClient(TEST_TOKEN, {
    fetchImpl: (async () => {
      called = true;
      return new Response("{}", { status: 200 });
    }) as typeof fetch,
  });

  await assert.rejects(() => client.setWebhook({ url: "http://example.com/webhook" }), /HTTPS/i);
  assert.equal(called, false);
});
