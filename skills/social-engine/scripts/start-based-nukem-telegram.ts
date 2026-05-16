#!/usr/bin/env tsx
import { writeFile, mkdir } from 'fs/promises';
import { resolve } from 'path';
import { setTimeout as delay } from 'timers/promises';
import { loadRuntimeEnv } from './env-loader.js';
import {
  classifyTelegramUpdateWithBasedNukem,
  formatTelegramNukemAudit,
  getTelegramBotInfo,
  resolveBasedNukemTelegramToken,
  sendTelegramMessage,
  type TelegramUpdateLike,
} from './based-nukem-telegram-adapter.js';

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

async function saveOffset(offset: number): Promise<void> {
  const statePath = resolve(process.cwd(), 'skills/social-engine/data/based-nukem-telegram-state.json');
  await mkdir(resolve(process.cwd(), 'skills/social-engine/data'), { recursive: true });
  await writeFile(statePath, JSON.stringify({ last_update_offset: offset, updated_at: new Date().toISOString() }, null, 2));
}

async function main(): Promise<void> {
  const token = resolveBasedNukemTelegramToken();
  if (!token) throw new Error('Missing BASED_NUKEM_TELEGRAM_BOT_TOKEN');

  const botInfo = await getTelegramBotInfo(token);
  console.log(`[based-nukem-telegram] bot=@${botInfo.username || 'unknown'} id=${botInfo.id} dry_run=${envFlag('BASED_NUKEM_TELEGRAM_DRY_RUN', true)} open_mode=${envFlag('BASED_NUKEM_TELEGRAM_OPEN_MODE', false)}`);

  const pollSeconds = envInt('BASED_NUKEM_TELEGRAM_POLL_SECONDS', 8);
  const once = process.argv.includes('--once') || process.env.BASED_NUKEM_TELEGRAM_ONCE === 'true';
  let offset = process.env.BASED_NUKEM_TELEGRAM_OFFSET ? Number.parseInt(process.env.BASED_NUKEM_TELEGRAM_OFFSET, 10) : 0;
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

    if (offset) await saveOffset(offset);
    if (once) break;
    await delay(pollSeconds * 1000);
  }
}

main().catch((err) => {
  console.error('[based-nukem-telegram] Fatal error:', (err as Error).message);
  process.exit(1);
});
