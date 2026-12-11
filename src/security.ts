import crypto from "node:crypto";
import type { BotCommand } from "./types.js";

/**
 * Telegram bot tokens follow `<bot_id>:<secret>` (e.g. `123456789:AAH...`).
 */
const BOT_TOKEN_PATTERN = /^\d{5,16}:[A-Za-z0-9_-]{20,}$/;

/**
 * Telegram webhook secret tokens may contain `A-Z`, `a-z`, `0-9`, `_`, and `-` (1-256 chars).
 */
const SECRET_TOKEN_PATTERN = /^[A-Za-z0-9_-]{1,256}$/;

/**
 * Telegram slash commands must be lowercase alphanumeric/underscores, 1-32 chars.
 */
const COMMAND_NAME_PATTERN = /^[a-z0-9_]{1,32}$/;

/**
 * Masks a sensitive token so it is safe for logs and terminal output.
 * Example: `123456789:AABBCCDDEEFFabcd` -> `1234...abcd`.
 */
export function maskToken(token: string | undefined | null): string {
  const trimmed = (token ?? "").trim();
  if (!trimmed) {
    return "(missing)";
  }
  if (trimmed.length <= 8) {
    return "****";
  }
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
}

/**
 * Removes any raw secret strings (such as the full bot token) from logs or errors.
 */
export function scrubSecrets(text: string, secrets: Array<string | undefined>): string {
  let clean = text;
  for (const secret of secrets) {
    const trimmed = secret?.trim();
    if (trimmed && trimmed.length >= 6) {
      clean = clean.split(trimmed).join(maskToken(trimmed));
    }
  }
  return clean;
}

/**
 * Validates that a Telegram bot token matches the expected `@BotFather` format.
 */
export function validateBotToken(token: string | undefined): { valid: true; token: string } | { valid: false; error: string } {
  const trimmed = (token ?? "").trim();
  if (!trimmed) {
    return {
      valid: false,
      error: "Bot token is missing. Get one from @BotFather on Telegram or run `npm run setup`.",
    };
  }
  if (!BOT_TOKEN_PATTERN.test(trimmed)) {
    return {
      valid: false,
      error:
        "Bot token format looks invalid. A Telegram token looks like `123456789:AAH...` (digits, colon, and at least 20 token characters).",
    };
  }
  return { valid: true, token: trimmed };
}

/**
 * Validates a Telegram webhook URL. Telegram strictly requires HTTPS URLs.
 */
export function validateWebhookUrl(rawUrl: string | undefined): { valid: true; url: string } | { valid: false; error: string } {
  const trimmed = (rawUrl ?? "").trim();
  if (!trimmed) {
    return {
      valid: false,
      error: "Webhook URL is missing. Set TELEGRAM_WEBHOOK_URL in `.env` or pass a URL argument.",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      error: `Invalid URL "${trimmed}". Please provide a full HTTPS address like https://your-domain.com/webhook.`,
    };
  }

  if (parsed.protocol !== "https:") {
    return {
      valid: false,
      error: `Webhook URL must use HTTPS (got "${parsed.protocol}//"). Telegram rejects plain HTTP webhooks. For local testing, use polling mode or an HTTPS tunnel.`,
    };
  }

  if (!parsed.hostname) {
    return {
      valid: false,
      error: "Webhook URL is missing a valid hostname.",
    };
  }

  return { valid: true, url: parsed.toString() };
}

/**
 * Validates an optional webhook `secret_token` sent via `X-Telegram-Bot-Api-Secret-Token`.
 */
export function validateSecretToken(secret: string | undefined): { valid: true; secret?: string } | { valid: false; error: string } {
  if (secret === undefined || secret.trim() === "") {
    return { valid: true, secret: undefined };
  }
  const trimmed = secret.trim();
  if (!SECRET_TOKEN_PATTERN.test(trimmed)) {
    return {
      valid: false,
      error: "Webhook secret token must be 1-256 characters using only A-Z, a-z, 0-9, `_`, or `-`.",
    };
  }
  return { valid: true, secret: trimmed };
}

/**
 * Validates an array of slash commands before uploading them to Telegram.
 */
export function validateCommands(input: unknown): { valid: true; commands: BotCommand[] } | { valid: false; error: string } {
  if (!Array.isArray(input) || input.length === 0) {
    return {
      valid: false,
      error: "Commands list must be a non-empty JSON array of `{ command, description }` objects.",
    };
  }
  if (input.length > 100) {
    return {
      valid: false,
      error: `Too many commands (${input.length}). Telegram allows up to 100 bot commands.`,
    };
  }

  const seen = new Set<string>();
  const normalized: BotCommand[] = [];

  for (let i = 0; i < input.length; i++) {
    const item = input[i] as Record<string, unknown> | null;
    if (!item || typeof item !== "object") {
      return { valid: false, error: `Command entry at index ${i} must be an object.` };
    }

    const rawCmd = typeof item.command === "string" ? item.command.trim().replace(/^\//, "").toLowerCase() : "";
    const rawDesc = typeof item.description === "string" ? item.description.trim() : "";

    if (!COMMAND_NAME_PATTERN.test(rawCmd)) {
      return {
        valid: false,
        error: `Invalid command "${String(item.command)}" at index ${i}. Use 1-32 lowercase letters, numbers, or underscores.`,
      };
    }
    if (seen.has(rawCmd)) {
      return {
        valid: false,
        error: `Duplicate command "/${rawCmd}" found in commands list.`,
      };
    }
    if (rawDesc.length < 3 || rawDesc.length > 256) {
      return {
        valid: false,
        error: `Description for "/${rawCmd}" must be between 3 and 256 characters.`,
      };
    }

    seen.add(rawCmd);
    normalized.push({ command: rawCmd, description: rawDesc });
  }

  return { valid: true, commands: normalized };
}

/**
 * Validates a Telegram chat ID (numeric user/group ID like `123456789` / `-100123...` or `@username`).
 */
export function validateChatId(chatId: string | undefined): { valid: true; chatId: string } | { valid: false; error: string } {
  const trimmed = (chatId ?? "").trim();
  if (!trimmed) {
    return {
      valid: false,
      error: "Chat ID is missing. Pass a numeric chat ID (e.g. 123456789) or set TELEGRAM_TEST_CHAT_ID in `.env`.",
    };
  }
  const isNumericId = /^-?\d{1,20}$/.test(trimmed);
  const isChannelUsername = /^@[A-Za-z0-9_]{5,}$/.test(trimmed);
  if (!isNumericId && !isChannelUsername) {
    return {
      valid: false,
      error: `Invalid chat ID "${trimmed}". Expected a numeric ID (e.g. 123456789 or -1001234567890) or @channel_username.`,
    };
  }
  return { valid: true, chatId: trimmed };
}

/**
 * Constant-time comparison helper for verifying Telegram webhook secret headers.
 */
export function safeEqualSecret(expected: string, provided: string | undefined): boolean {
  if (!provided) {
    return false;
  }
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * Generates a cryptographically secure random secret token safe for Telegram webhooks.
 */
export function generateWebhookSecret(byteLength = 24): string {
  return crypto.randomBytes(byteLength).toString("base64url");
}
