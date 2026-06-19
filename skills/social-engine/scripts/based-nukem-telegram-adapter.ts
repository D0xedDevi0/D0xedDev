import { screenMentionWithBasedNukem, type BasedNukemDecision } from './based-nukem-screener.js';
import { buildBasedNukemSystemPrompt } from './based-nukem-persona.js';
import { assertLiveWriteApprovedUnlessDryRun } from './live-write-approval.js';
import {
  findSelectableModel,
  formatModelMenu,
  isModelConfigured,
} from './model-registry.js';

export interface TelegramBotInfo {
  id: number;
  username?: string;
  first_name?: string;
  can_join_groups?: boolean;
  can_read_all_group_messages?: boolean;
  supports_inline_queries?: boolean;
}

export interface TelegramUserLike {
  id?: number;
  username?: string;
  first_name?: string;
  is_bot?: boolean;
}

export interface TelegramMessageLike {
  message_id: number;
  text?: string;
  caption?: string;
  chat?: { id?: number | string; type?: string; title?: string; username?: string };
  from?: TelegramUserLike;
  reply_to_message?: { from?: TelegramUserLike };
  entities?: Array<{ type: string; offset: number; length: number }>;
}

export interface TelegramUpdateLike {
  update_id: number;
  message?: TelegramMessageLike;
  edited_message?: TelegramMessageLike;
}

export interface TelegramNukemRuntimeOptions {
  token?: string;
  dryRun?: boolean;
  botUsername?: string;
  botId?: number;
  allowedChatIds?: Set<string>;
  openMode?: boolean;
  ackEnabled?: boolean;
}

export interface TelegramNukemClassification {
  updateId: number;
  chatId?: string;
  messageId: number;
  fromUserId?: string;
  fromUsername?: string;
  addressedToBot: boolean;
  policyMode: 'mention-only' | 'open';
  decision: BasedNukemDecision;
  wouldAck: boolean;
  wouldReply: boolean;
  replyText?: string;
}

function normalizeUsername(username?: string): string | undefined {
  const normalized = username?.trim().replace(/^@/, '').toLowerCase();
  return normalized || undefined;
}

function messageText(message: TelegramMessageLike): string {
  return (message.text || message.caption || '').trim();
}

function envFlag(name: string, defaultValue: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined) return defaultValue;
  return !['0', 'false', 'no', 'off'].includes(raw.trim().toLowerCase());
}

export function parseAllowedChatIds(raw = process.env.BASED_NUKEM_TELEGRAM_ALLOWED_CHAT_IDS || ''): Set<string> {
  return new Set(
    raw
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
  );
}

export function resolveBasedNukemTelegramToken(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const token = env.BASED_NUKEM_TELEGRAM_BOT_TOKEN || env.TELEGRAM_BASED_NUKEM_BOT_TOKEN || env.NUKEM_TELEGRAM_BOT_TOKEN;
  if (token) return token;
  if (env.BASED_NUKEM_TELEGRAM_ALLOW_GENERIC_TOKEN === 'true') return env.TELEGRAM_BOT_TOKEN;
  return undefined;
}

export function isTelegramMessageAddressedToNukem(
  message: TelegramMessageLike,
  botUsername?: string,
  botId?: number,
): boolean {
  const username = normalizeUsername(botUsername);
  const text = messageText(message).toLowerCase();
  if (username && text.includes(`@${username}`)) return true;

  const entities = Array.isArray(message.entities) ? message.entities : [];
  if (username && entities.some((entity) => {
    if (entity.type !== 'mention' && entity.type !== 'text_mention') return false;
    const mentionText = text.slice(entity.offset, entity.offset + entity.length);
    return mentionText === `@${username}`;
  })) return true;

  const replyFrom = message.reply_to_message?.from;
  if (botId && replyFrom?.id === botId) return true;
  if (username && normalizeUsername(replyFrom?.username) === username) return true;
  return false;
}

export async function getTelegramBotInfo(token = resolveBasedNukemTelegramToken()): Promise<TelegramBotInfo> {
  if (!token) throw new Error('Missing Based NUKEM Telegram token');
  const res = await fetch(`https://api.telegram.org/bot${token}/getMe`);
  if (!res.ok) throw new Error(`Telegram getMe failed with HTTP ${res.status}`);
  const data = await res.json() as { ok?: boolean; result?: TelegramBotInfo; description?: string };
  if (!data.ok || !data.result) throw new Error(data.description || 'Telegram getMe returned no bot info');
  return data.result;
}

export function classifyTelegramUpdateWithBasedNukem(
  update: TelegramUpdateLike,
  options: TelegramNukemRuntimeOptions = {},
): TelegramNukemClassification | null {
  const message = update.message || update.edited_message;
  if (!message) return null;
  const text = messageText(message);
  if (!text) return null;

  const chatId = message.chat?.id !== undefined ? String(message.chat.id) : undefined;
  const allowedChatIds = options.allowedChatIds ?? parseAllowedChatIds();
  const openMode = options.openMode ?? envFlag('BASED_NUKEM_TELEGRAM_OPEN_MODE', false);
  const allowedChat = Boolean(chatId && allowedChatIds.has(chatId));
  const addressedToBot = isTelegramMessageAddressedToNukem(message, options.botUsername, options.botId);

  if (!openMode && !allowedChat && !addressedToBot) return null;

  const decision = screenMentionWithBasedNukem(
    {
      mentionId: `telegram:${chatId || 'unknown'}:${message.message_id}`,
      text,
      authorHandle: message.from?.username,
      authorId: message.from?.id !== undefined ? String(message.from.id) : undefined,
    },
    { ...process.env, SOCIAL_AUTO_REPLY_TIER: process.env.BASED_NUKEM_TELEGRAM_AUTO_REPLY_TIER || process.env.SOCIAL_AUTO_REPLY_TIER || 'safe_only' },
  );

  const dryRun = options.dryRun ?? envFlag('BASED_NUKEM_TELEGRAM_DRY_RUN', true);
  const ackEnabled = options.ackEnabled ?? envFlag('BASED_NUKEM_TELEGRAM_ACK_ENABLED', true);

  return {
    updateId: update.update_id,
    chatId,
    messageId: message.message_id,
    fromUserId: message.from?.id !== undefined ? String(message.from.id) : undefined,
    fromUsername: message.from?.username,
    addressedToBot,
    policyMode: openMode || allowedChat ? 'open' : 'mention-only',
    decision,
    wouldAck: ackEnabled,
    wouldReply: !dryRun && decision.action === 'auto_reply',
    replyText: decision.action === 'auto_reply'
      ? 'Stay Based, stay safe. NUKEM has eyes on it. ☢️🟦'
      : undefined,
  };
}

export async function sendTelegramMessage(params: {
  token?: string;
  chatId: string;
  text: string;
  replyToMessageId?: number;
  dryRun?: boolean;
}): Promise<{ dryRun: boolean; ok: boolean; messageId?: number }> {
  const dryRun = params.dryRun ?? envFlag('BASED_NUKEM_TELEGRAM_DRY_RUN', true);
  assertLiveWriteApprovedUnlessDryRun('Based NUKEM Telegram message', dryRun);
  if (dryRun) return { dryRun: true, ok: true };
  const token = params.token || resolveBasedNukemTelegramToken();
  if (!token) throw new Error('Missing Based NUKEM Telegram token');

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      chat_id: params.chatId,
      text: params.text,
      reply_to_message_id: params.replyToMessageId,
      disable_web_page_preview: true,
    }),
  });
  if (!res.ok) throw new Error(`Telegram sendMessage failed with HTTP ${res.status}`);
  const data = await res.json() as { ok?: boolean; result?: { message_id?: number }; description?: string };
  if (!data.ok) throw new Error(data.description || 'Telegram sendMessage failed');
  return { dryRun: false, ok: true, messageId: data.result?.message_id };
}

export function formatTelegramNukemAudit(entry: TelegramNukemClassification): string {
  return JSON.stringify({
    update_id: entry.updateId,
    src_chat_id: entry.chatId || null,
    src_msg_id: entry.messageId,
    src_user_id: entry.fromUserId || null,
    src_username: entry.fromUsername || null,
    classifier_label: entry.decision.action,
    severity: entry.decision.severity,
    risk_flags: entry.decision.riskFlags,
    policy_mode: entry.policyMode,
    addressed_to_bot: entry.addressedToBot,
    outcome: entry.wouldReply ? 'would_reply' : entry.wouldAck ? 'would_ack_only' : 'observe_only',
    timestamp: new Date().toISOString(),
  });
}

export function getBasedNukemTelegramPrompt(): string {
  return buildBasedNukemSystemPrompt('telegram');
}

// ─── /model slash command ───────────────────────────────────────────────────

export type TelegramCommand =
  | { kind: 'model-list' }
  | { kind: 'model-set'; query: string };

/**
 * Parse a Telegram slash command. Returns null for anything that is not a
 * `/model` command addressed at this bot. Handles the group-chat
 * `/model@BotUsername` suffix and ignores `/model@OtherBot`.
 */
export function parseTelegramCommand(
  text: string,
  botUsername?: string,
): TelegramCommand | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith('/')) return null;

  const [rawToken, ...rest] = trimmed.split(/\s+/);
  let command = rawToken.toLowerCase();

  const atIndex = command.indexOf('@');
  if (atIndex !== -1) {
    const target = command.slice(atIndex + 1);
    command = command.slice(0, atIndex);
    const expected = normalizeUsername(botUsername);
    if (expected && target && target !== expected) return null; // for another bot
  }

  if (command !== '/model') return null;

  const arg = rest.join(' ').trim();
  return arg ? { kind: 'model-set', query: arg } : { kind: 'model-list' };
}

export interface TelegramModelCommandResult {
  replyText: string;
  /** Set only when a valid model was selected; persist this as the active model. */
  selectedModel?: string;
}

/**
 * Produce the reply for a `/model` command. Pure — the caller persists
 * `selectedModel` and sends `replyText` (subject to the usual dry-run gate).
 */
export function handleTelegramModelCommand(
  command: TelegramCommand,
  activeModelId: string,
  env: NodeJS.ProcessEnv = process.env,
): TelegramModelCommandResult {
  if (command.kind === 'model-list') {
    return { replyText: formatModelMenu(activeModelId, env) };
  }

  const match = findSelectableModel(command.query);
  if (!match) {
    return {
      replyText: `⚠️ Unknown model "${command.query}". Run /model to see the menu.`,
    };
  }

  const note = isModelConfigured(match, env)
    ? ''
    : `\n⚠️ ${match.apiKeyEnv} is not set — add it on the Hermes container for this model to answer.`;

  return {
    replyText: `✅ Model set to ${match.label} (${match.id}).${note}`,
    selectedModel: match.id,
  };
}
