#!/usr/bin/env tsx
import { readFile, writeFile, mkdir } from 'fs/promises';
import { resolve } from 'path';
import { setTimeout as delay } from 'timers/promises';
import { loadRuntimeEnv } from './env-loader.js';
import {
  classifyTelegramUpdateWithBasedNukem,
  formatTelegramNukemAudit,
  getTelegramBotInfo,
  handleTelegramModelCommand,
  isTelegramMessageAddressedToNukem,
  parseAllowedChatIds,
  parseTelegramCommand,
  resolveBasedNukemTelegramToken,
  sendTelegramMessage,
  type TelegramUpdateLike,
} from './based-nukem-telegram-adapter.js';
import { resolveBasedNukemTelegramModel } from './social-runtime.js';

loadRuntimeEnv();

interface TelegramGetUpdatesResponse {
  ok?: boolean;
  result?: TelegramUpdateLike[];
  description?: string;
}

function envFlag(name: string, defaultValue: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined) return defaultValue;
  return !['0', 'false', 'no', 'off'].includes(raw.trim().toLowerCase());
}

function envInt(name: string, defaultValue: number): number {
  const raw = process.env[name];
  if (!raw) return defaultValue;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultValue;
}

async function telegramApi<T>(token: string, method: string, body?: Record<string, unknown>): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json() as T & { ok?: boolean; description?: string };
  if (!res.ok || data.ok === false) {
    throw new Error(data.description || `Telegram ${method} failed with HTTP ${res.status}`);
  }
  return data;
}

const STATE_DIR = resolve(process.cwd(), 'skills/social-engine/data');
const STATE_PATH = resolve(STATE_DIR, 'based-nukem-telegram-state.json');

interface TelegramBotState {
  last_update_offset?: number;
  selected_model?: string;
  updated_at?: string;
}

async function readState(): Promise<TelegramBotState> {
  try {
    return JSON.parse(await readFile(STATE_PATH, 'utf-8')) as TelegramBotState;
  } catch {
    return {};
  }
}

async function saveState(state: TelegramBotState): Promise<void> {
  await mkdir(STATE_DIR, { recursive: true });
  await writeFile(
    STATE_PATH,
    JSON.stringify({ ...state, updated_at: new Date().toISOString() }, null, 2),
  );
}

async function main(): Promise<void> {
  const token = resolveBasedNukemTelegramToken();
  if (!token) throw new Error('Missing BASED_NUKEM_TELEGRAM_BOT_TOKEN');

  const botInfo = await getTelegramBotInfo(token);

  // Active model: in-chat /model selection (persisted) overrides the env default.
  const state = await readState();
  let activeModel = state.selected_model || resolveBasedNukemTelegramModel();

  console.log(`[based-nukem-telegram] bot=@${botInfo.username || 'unknown'} id=${botInfo.id} model=${activeModel} dry_run=${envFlag('BASED_NUKEM_TELEGRAM_DRY_RUN', true)} open_mode=${envFlag('BASED_NUKEM_TELEGRAM_OPEN_MODE', false)}`);

  const openMode = envFlag('BASED_NUKEM_TELEGRAM_OPEN_MODE', false);
  const allowedChatIds = parseAllowedChatIds();
  const pollSeconds = envInt('BASED_NUKEM_TELEGRAM_POLL_SECONDS', 8);
  const once = process.argv.includes('--once') || process.env.BASED_NUKEM_TELEGRAM_ONCE === 'true';
  let offset = process.env.BASED_NUKEM_TELEGRAM_OFFSET
    ? Number.parseInt(process.env.BASED_NUKEM_TELEGRAM_OFFSET, 10)
    : state.last_update_offset || 0;
  if (!Number.isFinite(offset)) offset = 0;

  while (true) {
    const data = await telegramApi<TelegramGetUpdatesResponse>(token, 'getUpdates', {
      offset: offset || undefined,
      timeout: once ? 1 : Math.min(30, Math.max(1, pollSeconds)),
      allowed_updates: ['message', 'edited_message'],
    });

    const updates = data.result || [];
    for (const update of updates) {
      offset = Math.max(offset, update.update_id + 1);

      // Handle the /model control command before persona screening.
      const message = update.message || update.edited_message;
      const commandText = (message?.text || message?.caption || '').trim();
      const command = message ? parseTelegramCommand(commandText, botInfo.username) : null;
      if (command && message) {
        const chatId = message.chat?.id !== undefined ? String(message.chat.id) : undefined;
        const isPrivate = message.chat?.type === 'private';
        const allowed =
          isPrivate ||
          openMode ||
          (chatId !== undefined && allowedChatIds.has(chatId)) ||
          isTelegramMessageAddressedToNukem(message, botInfo.username, botInfo.id);
        if (allowed && chatId) {
          const result = handleTelegramModelCommand(command, activeModel);
          if (result.selectedModel) {
            activeModel = result.selectedModel;
            await saveState({ last_update_offset: offset, selected_model: activeModel });
          }
          console.log(
            `[based-nukem-telegram] model_command=${JSON.stringify({ chat_id: chatId, kind: command.kind, active_model: activeModel })}`,
          );
          const sent = await sendTelegramMessage({
            token,
            chatId,
            text: result.replyText,
            replyToMessageId: message.message_id,
          });
          if (sent.dryRun) {
            console.log(`[based-nukem-telegram] /model reply (dry-run, not sent):\n${result.replyText}`);
          }
          continue;
        }
      }

      const entry = classifyTelegramUpdateWithBasedNukem(update, {
        token,
        botUsername: botInfo.username,
        botId: botInfo.id,
      });
      if (!entry) continue;
      console.log(`[based-nukem-telegram] ${formatTelegramNukemAudit(entry)}`);
      if (entry.chatId && entry.replyText && entry.wouldReply) {
        const result = await sendTelegramMessage({
          token,
          chatId: entry.chatId,
          text: entry.replyText,
          replyToMessageId: entry.messageId,
        });
        console.log(`[based-nukem-telegram] send_result=${JSON.stringify({ ok: result.ok, dry_run: result.dryRun, message_id: result.messageId || null })}`);
      }
    }

    if (offset) await saveState({ last_update_offset: offset, selected_model: activeModel });
    if (once) break;
    await delay(pollSeconds * 1000);
  }
}

main().catch((err) => {
  console.error('[based-nukem-telegram] Fatal error:', (err as Error).message);
  process.exit(1);
});
