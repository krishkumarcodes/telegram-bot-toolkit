import type { TelegramUpdate } from "./types.js";
import type { TelegramClient } from "./client.js";
import { updateEnvKeys } from "./env.js";

export interface PollingLoopOptions {
  timeoutSeconds?: number;
  limit?: number;
  allowedUpdates?: string[];
  signal?: AbortSignal;
  onError?: (err: unknown) => void;
}

/**
 * Enables polling mode cleanly by deleting any active webhook and updating `.env`.
 */
export async function enablePollingMode(
  client: TelegramClient,
  options: { dropPendingUpdates?: boolean; envPath?: string } = {}
): Promise<void> {
  await client.deleteWebhook(options.dropPendingUpdates ?? false);
  updateEnvKeys(
    {
      TELEGRAM_MODE: "polling",
      TELEGRAM_POLLING_ENABLED: "true",
    },
    options.envPath
  );
}

/**
 * Disables polling mode flag in `.env` (switching mode flag to `webhook`).
 */
export function disablePollingMode(envPath?: string): void {
  updateEnvKeys(
    {
      TELEGRAM_MODE: "webhook",
      TELEGRAM_POLLING_ENABLED: "false",
    },
    envPath
  );
}

/**
 * Long-polling loop for receiving Telegram updates cleanly in development or standalone scripts.
 */
export async function startPollingLoop(
  client: TelegramClient,
  onUpdate: (update: TelegramUpdate) => Promise<void> | void,
  options: PollingLoopOptions = {}
): Promise<void> {
  let offset: number | undefined;
  const timeoutSeconds = options.timeoutSeconds ?? 25;

  while (!options.signal?.aborted) {
    try {
      const updates = await client.getUpdates({
        offset,
        limit: options.limit,
        timeoutSeconds,
        allowedUpdates: options.allowedUpdates,
      });

      for (const update of updates) {
        offset = update.update_id + 1;
        if (options.signal?.aborted) {
          break;
        }
        await onUpdate(update);
      }
    } catch (err) {
      if (options.signal?.aborted) {
        break;
      }
      if (options.onError) {
        options.onError(err);
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[polling] error: ${msg}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}
