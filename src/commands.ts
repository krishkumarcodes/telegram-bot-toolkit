import fs from "node:fs";
import path from "node:path";
import type { BotCommand } from "./types.js";
import { validateCommands } from "./security.js";

/**
 * Reads and validates bot slash commands from a JSON file (defaults to `commands.json`).
 */
export function loadCommandsFile(filePath = "commands.json"): BotCommand[] {
  const resolved = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(
      `Commands file not found at "${filePath}". Copy commands.example.json to commands.json or pass a file path.`
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(resolved, "utf8"));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Invalid JSON inside "${filePath}": ${msg}`, { cause: err });
  }

  const check = validateCommands(parsed);
  if (!check.valid) {
    throw new Error(check.error);
  }

  return check.commands;
}
