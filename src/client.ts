import type {
  BotCommand,
  BotDescription,
  BotName,
  BotShortDescription,
  TelegramApiResponse,
  TelegramMessage,
  TelegramUpdate,
  TelegramUser,
  WebhookInfo,
} from "./types.js";
import {
  scrubSecrets,
  validateBotToken,
  validateChatId,
  validateCommands,
  validateSecretToken,
  validateWebhookUrl,
} from "./security.js";

export interface TelegramClientOptions {
  apiBaseUrl?: string;
  maxRetries?: number;
  baseRetryDelayMs?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Custom error thrown for Telegram API and network failures with beginner-friendly hints.
 * Guarantees the raw bot token is scrubbed from all error text.
 */
export class TelegramApiError extends Error {
  public readonly method: string;
  public readonly statusCode: number;
  public readonly errorCode?: number;
  public readonly retryAfter?: number;

  constructor(params: {
    method: string;
    message: string;
    statusCode: number;
    errorCode?: number;
    retryAfter?: number;
  }) {
    super(params.message);
    this.name = "TelegramApiError";
    this.method = params.method;
    this.statusCode = params.statusCode;
    this.errorCode = params.errorCode;
    this.retryAfter = params.retryAfter;
  }
}

/**
 * Translates raw Telegram API error codes/descriptions into clear, actionable guidance.
 */
export function humanizeTelegramError(
  method: string,
  statusCode: number,
  rawDescription: string | undefined
): string {
  const desc = (rawDescription ?? "Unknown Telegram API error").trim();
  const lower = desc.toLowerCase();

  if (statusCode === 401 || lower.includes("unauthorized")) {
    return "Your bot token was rejected by Telegram (401 Unauthorized). Check TELEGRAM_BOT_TOKEN with @BotFather or run `npm run setup`.";
  }

  if (statusCode === 404 || lower.includes("not found")) {
    return `Telegram returned 404 for "${method}". Verify that your bot token is active and correctly formatted.`;
  }

  if (statusCode === 403 || lower.includes("bot was blocked") || lower.includes("can't initiate conversation")) {
    return "Telegram blocked delivery (403 Forbidden). Make sure you opened the bot in Telegram and clicked Start, or that it wasn't blocked.";
  }

  if (statusCode === 409 || lower.includes("can't use getupdates method while webhook is active")) {
    return "Conflict (409): Polling cannot run while a webhook is active. Run `npm run webhook:delete` or `npm run polling:on` first.";
  }

  if (lower.includes("chat not found")) {
    return "Chat not found (400). Double-check the chat ID and make sure you have sent at least one message (e.g. /start) to the bot.";
  }

  if (lower.includes("https")) {
    return `Webhook error: ${desc}. Telegram webhooks require a public HTTPS URL.`;
  }

  if (statusCode === 429) {
    return `Rate limited by Telegram (429 Too Many Requests): ${desc}.`;
  }

  return `Telegram API "${method}" failed (${statusCode}): ${desc}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Lightweight HTTPS client for the official Telegram Bot API using Node 20+ native `fetch`.
 */
export class TelegramClient {
  private readonly token: string;
  private readonly apiBaseUrl: string;
  private readonly maxRetries: number;
  private readonly baseRetryDelayMs: number;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(token: string, options: TelegramClientOptions = {}) {
    const check = validateBotToken(token);
    if (!check.valid) {
      throw new Error(check.error);
    }

    this.token = check.token;
    this.apiBaseUrl = (options.apiBaseUrl ?? "https://api.telegram.org").replace(/\/+$/, "");
    this.maxRetries = options.maxRetries ?? 3;
    this.baseRetryDelayMs = options.baseRetryDelayMs ?? 500;
    this.timeoutMs = options.timeoutMs ?? 15000;
    this.fetchFn = options.fetchImpl ?? globalThis.fetch;
  }

  /**
   * Sends a JSON POST request to a Telegram Bot API method with rate-limit (429) and transient retries.
   */
  async call<T>(method: string, payload?: Record<string, unknown>, extraTimeoutMs = 0): Promise<T> {
    const endpoint = `${this.apiBaseUrl}/bot${this.token}/${method}`;
    let lastError: unknown;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs + extraTimeoutMs);

      try {
        const res = await this.fetchFn(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload ? JSON.stringify(payload) : undefined,
          signal: controller.signal,
        });

        clearTimeout(timer);

        let body: TelegramApiResponse<T> | undefined;
        try {
          body = (await res.json()) as TelegramApiResponse<T>;
        } catch {
          // Non-JSON response (e.g., proxy gateway error)
        }

        if (res.ok && body?.ok && body.result !== undefined) {
          return body.result;
        }

        const statusCode = body?.error_code ?? res.status;
        const retryAfterSec = body?.parameters?.retry_after;
        const rawDesc = scrubSecrets(body?.description ?? res.statusText, [this.token]);

        // Handle Telegram rate limit (HTTP 429) with exact retry_after wait
        if (statusCode === 429 && attempt < this.maxRetries) {
          const waitMs = Math.min((retryAfterSec ?? 2) * 1000, 15000);
          await sleep(waitMs);
          continue;
        }

        // Retry transient 5xx server errors with exponential backoff
        if (statusCode >= 500 && statusCode < 600 && attempt < this.maxRetries) {
          await sleep(this.baseRetryDelayMs * 2 ** attempt);
          continue;
        }

        throw new TelegramApiError({
          method,
          statusCode,
          errorCode: body?.error_code,
          retryAfter: retryAfterSec,
          message: scrubSecrets(humanizeTelegramError(method, statusCode, rawDesc), [this.token]),
        });
      } catch (err) {
        clearTimeout(timer);
        if (err instanceof TelegramApiError) {
          throw err;
        }

        lastError = err;
        if (attempt < this.maxRetries) {
          await sleep(this.baseRetryDelayMs * 2 ** attempt);
          continue;
        }
      }
    }

    const rawMsg = lastError instanceof Error ? lastError.message : String(lastError);
    throw new TelegramApiError({
      method,
      statusCode: 0,
      message: scrubSecrets(
        `Network request to Telegram "${method}" failed after ${this.maxRetries + 1} attempts: ${rawMsg}`,
        [this.token]
      ),
    });
  }

  /**
   * Validates the bot token and returns bot identity details.
   */
  getMe(): Promise<TelegramUser> {
    return this.call<TelegramUser>("getMe");
  }

  /**
   * Configures an HTTPS webhook URL with optional secret token validation.
   */
  async setWebhook(options: {
    url: string;
    secretToken?: string;
    dropPendingUpdates?: boolean;
    maxConnections?: number;
    allowedUpdates?: string[];
  }): Promise<boolean> {
    const urlCheck = validateWebhookUrl(options.url);
    if (!urlCheck.valid) {
      throw new Error(urlCheck.error);
    }

    const secretCheck = validateSecretToken(options.secretToken);
    if (!secretCheck.valid) {
      throw new Error(secretCheck.error);
    }

    const payload: Record<string, unknown> = {
      url: urlCheck.url,
    };
    if (secretCheck.secret) {
      payload.secret_token = secretCheck.secret;
    }
    if (options.dropPendingUpdates !== undefined) {
      payload.drop_pending_updates = options.dropPendingUpdates;
    }
    if (options.maxConnections !== undefined) {
      payload.max_connections = options.maxConnections;
    }
    if (options.allowedUpdates !== undefined) {
      payload.allowed_updates = options.allowedUpdates;
    }

    return this.call<boolean>("setWebhook", payload);
  }

  getWebhookInfo(): Promise<WebhookInfo> {
    return this.call<WebhookInfo>("getWebhookInfo");
  }

  deleteWebhook(dropPendingUpdates = false): Promise<boolean> {
    return this.call<boolean>("deleteWebhook", {
      drop_pending_updates: dropPendingUpdates,
    });
  }

  /**
   * Fetches updates using long polling (`getUpdates`).
   */
  getUpdates(options: {
    offset?: number;
    limit?: number;
    timeoutSeconds?: number;
    allowedUpdates?: string[];
  } = {}): Promise<TelegramUpdate[]> {
    const timeoutSeconds = options.timeoutSeconds ?? 25;
    const payload: Record<string, unknown> = {
      timeout: timeoutSeconds,
    };
    if (options.offset !== undefined) {
      payload.offset = options.offset;
    }
    if (options.limit !== undefined) {
      payload.limit = options.limit;
    }
    if (options.allowedUpdates !== undefined) {
      payload.allowed_updates = options.allowedUpdates;
    }

    return this.call<TelegramUpdate[]>("getUpdates", payload, timeoutSeconds * 1000);
  }

  async setMyCommands(commands: BotCommand[]): Promise<boolean> {
    const check = validateCommands(commands);
    if (!check.valid) {
      throw new Error(check.error);
    }
    return this.call<boolean>("setMyCommands", { commands: check.commands });
  }

  getMyCommands(): Promise<BotCommand[]> {
    return this.call<BotCommand[]>("getMyCommands");
  }

  deleteMyCommands(): Promise<boolean> {
    return this.call<boolean>("deleteMyCommands");
  }

  setMyName(name: string): Promise<boolean> {
    return this.call<boolean>("setMyName", { name });
  }

  getMyName(): Promise<BotName> {
    return this.call<BotName>("getMyName");
  }

  setMyDescription(description: string): Promise<boolean> {
    return this.call<boolean>("setMyDescription", { description });
  }

  getMyDescription(): Promise<BotDescription> {
    return this.call<BotDescription>("getMyDescription");
  }

  setMyShortDescription(shortDescription: string): Promise<boolean> {
    return this.call<boolean>("setMyShortDescription", {
      short_description: shortDescription,
    });
  }

  getMyShortDescription(): Promise<BotShortDescription> {
    return this.call<BotShortDescription>("getMyShortDescription");
  }

  /**
   * Sends a text message to the specified chat ID.
   */
  async sendMessage(
    chatId: string | number,
    text: string,
    options: { parseMode?: "MarkdownV2" | "HTML"; disableNotification?: boolean } = {}
  ): Promise<TelegramMessage> {
    const chatCheck = validateChatId(String(chatId));
    if (!chatCheck.valid) {
      throw new Error(chatCheck.error);
    }

    const trimmedText = text.trim();
    if (!trimmedText) {
      throw new Error("Message text cannot be empty.");
    }

    const payload: Record<string, unknown> = {
      chat_id: chatCheck.chatId,
      text: trimmedText,
    };
    if (options.parseMode) {
      payload.parse_mode = options.parseMode;
    }
    if (options.disableNotification !== undefined) {
      payload.disable_notification = options.disableNotification;
    }

    return this.call<TelegramMessage>("sendMessage", payload);
  }
}
