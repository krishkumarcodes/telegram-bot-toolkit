/**
 * Standard Telegram Bot API response wrapper returned by every HTTPS endpoint.
 */
export interface TelegramApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
  parameters?: {
    migrate_to_chat_id?: number;
    retry_after?: number;
  };
}

/**
 * Basic Telegram User/Bot profile returned by `getMe` and message senders.
 */
export interface TelegramUser {
  id: number;
  is_bot: boolean;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  can_join_groups?: boolean;
  can_read_all_group_messages?: boolean;
  supports_inline_queries?: boolean;
}

/**
 * Webhook status returned by `getWebhookInfo`.
 */
export interface WebhookInfo {
  url: string;
  has_custom_certificate: boolean;
  pending_update_count: number;
  ip_address?: string;
  last_error_date?: number;
  last_error_message?: string;
  last_synchronization_error_date?: number;
  max_connections?: number;
  allowed_updates?: string[];
}

/**
 * Bot slash command definition shown in Telegram's command menu.
 */
export interface BotCommand {
  command: string;
  description: string;
}

export interface BotName {
  name: string;
}

export interface BotDescription {
  description: string;
}

export interface BotShortDescription {
  short_description: string;
}

export interface TelegramChat {
  id: number;
  type: "private" | "group" | "supergroup" | "channel" | string;
  title?: string;
  username?: string;
  first_name?: string;
  last_name?: string;
}

export interface TelegramMessage {
  message_id: number;
  date: number;
  chat: TelegramChat;
  from?: TelegramUser;
  text?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  edited_message?: TelegramMessage;
  channel_post?: TelegramMessage;
}

export type BotMode = "polling" | "webhook";

/**
 * Runtime configuration parsed from `.env` and `process.env`.
 */
export interface EnvConfig {
  botToken: string;
  mode: BotMode;
  pollingEnabled: boolean;
  webhookUrl?: string;
  webhookSecret?: string;
  port: number;
  testChatId?: string;
  botName?: string;
  botShortDescription?: string;
  botDescription?: string;
  commandsFile: string;
}

export type CheckStatus = "PASS" | "WARN" | "FAIL";

export interface HealthCheckItem {
  name: string;
  status: CheckStatus;
  detail: string;
}

export interface HealthReport {
  ok: boolean;
  passed: number;
  warnings: number;
  failed: number;
  items: HealthCheckItem[];
}
