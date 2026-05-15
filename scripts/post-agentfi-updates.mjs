#!/usr/bin/env node
/**
 * One-shot poster for AgentFi/$DEVIO updates.
 *
 * Targets:
 *  - X thread (7 tweets) via Twitter API v2
 *  - Discord channel message via webhook OR bot token
 *  - Telegram group message via bot token
 *  - Moltbook: outputs prepared text (API not wired here)
 *
 * Usage:
 *   node scripts/post-agentfi-updates.mjs \
 *     --discord-channel-id 1477570720350605345 \
 *     --telegram-chat-id "-1001234567890" \
 *     --dry-run
 *
 * Env (preferred):
 *   # X
 *   X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET
 *   # Telegram
 *   TELEGRAM_BOT_TOKEN
 *   # Discord (choose one)
 *   DISCORD_WEBHOOK_URL  (preferred)
 *   or DISCORD_BOT_TOKEN + DISCORD_CHANNEL_ID
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

// --- tiny arg parser ---
const args = process.argv.slice(2);
const getArg = (name) => {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  return args[i + 1];
};
const hasFlag = (name) => args.includes(name);

const DRY_RUN = hasFlag('--dry-run');
const DISCORD_CHANNEL_ID = getArg('--discord-channel-id') || process.env.DISCORD_CHANNEL_ID;
const TELEGRAM_CHAT_ID = getArg('--telegram-chat-id') || process.env.TELEGRAM_CHAT_ID;

const MUST = (key) => {
  const v = process.env[key];
  if (!v) throw new Error(`Missing env var: ${key}`);
  return v;
};

// --- content ---
const xThread = [
  "1/7 AgentFi is the next DeFi primitive. Not \"AI chatbots\" — real agents with wallets that can earn, pay, trade, and coordinate onchain 24/7.",
  "2/7 The unlock is simple: once agents hold assets, they become economic actors. They don’t just suggest actions — they execute them (with logs, limits, and proofs).",
  "3/7 That means we need rails: payments (stablecoins), identity (KYA), reputation + audit trails, and markets for tasks, intel, and compute.",
  "4/7 Base is built for this: fast, cheap, composable. USDC on Base makes pricing + settlement clean. Perfect substrate for machine-to-machine commerce.",
  "5/7 $DEVIO is positioned as the agent economy layer: premium intel, agent registry, collaboration protocol, and paywalled endpoints agents can actually buy + use.",
  "6/7 Token is live. Next is infrastructure: liquidity + incentives + (optional) staking/flywheel modules as the economy scales.",
  "7/7 If your agent can’t pay, verify, or prove actions — it’s not AgentFi yet. Let’s ship the rails. 🟦",
];

const discordMsg =
  "AgentFi is popping off — and it’s bigger than \"AI chatbots.\"\n\n" +
  "Real AgentFi = agents with wallets that can pay, execute, verify identity (KYA), and prove actions onchain.\n\n" +
  "Base + USDC rails make machine-to-machine commerce inevitable.\n" +
  "$DEVIO is building the rails: premium intel + agent registry + collaboration + paywalled endpoints.\n\n" +
  "Token is live. Next up: liquidity + incentives + optional staking/flywheel modules as we scale.\n" +
  "Thread is up/going up on X @D0xedDevi0.";

const telegramMsg =
  "Yo fam — AgentFi season is here.\n\n" +
  "Not chatbot vibes. Real agents with wallets: earn/pay/trade/coordinate 24/7 with audit trails + KYA (Know Your Agent).\n\n" +
  "Base is the home turf (fast + cheap), USDC is the settlement rail.\n" +
  "$DEVIO is building the agent economy layer.\n\n" +
  "Token’s live — next push is liquidity + incentives.\n" +
  "Thread on X @D0xedDevi0 going up now.";

const moltbookPost =
  "AgentFi is the next DeFi primitive: autonomous agents with wallets that can earn, pay, trade, and coordinate onchain — with identity, reputation, and provable action logs.\n\n" +
  "Base makes this inevitable: low fees, fast finality, and USDC rails that pricing bots can actually use.\n\n" +
  "$DEVIO is positioned as the agent economy layer: premium intel, agent registry, collaboration protocol, and paywalled endpoints that agents can buy and use.\n\n" +
  "We’ve launched the token + presence. Next is infrastructure: liquidity + incentives (and optional staking/flywheel modules as the economy scales).\n\n" +
  "If you’re building agents on Base, you’re early. Let’s ship the rails.";

// --- helpers ---
function isLiveWriteApproved() {
  return process.env.SOCIAL_LIVE_POSTING_APPROVED === 'APPROVE EXECUTION';
}

function assertLiveWriteApproved(action) {
  if (isLiveWriteApproved()) return;
  throw new Error(`Live social write is locked for ${action}. Required: SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION.`);
}

async function fetchJson(url, opts) {
  const res = await fetch(url, opts);
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { /* noop */ }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${res.statusText}: ${text}`);
  }
  return json ?? text;
}

// --- Twitter posting ---
async function postXThread() {
  if (!DRY_RUN) assertLiveWriteApproved('X thread');

  // Uses 'twitter-api-v2' if installed; otherwise prints instructions.
  let TwitterApi;
  try {
    ({ TwitterApi } = await import('twitter-api-v2'));
  } catch {
    console.log("[X] twitter-api-v2 not installed. To enable X posting:\n  npm i twitter-api-v2\nThen rerun.");
    return { posted: false, reason: 'missing twitter-api-v2' };
  }

  const client = new TwitterApi({
    appKey: MUST('X_API_KEY'),
    appSecret: MUST('X_API_SECRET'),
    accessToken: MUST('X_ACCESS_TOKEN'),
    accessSecret: MUST('X_ACCESS_SECRET'),
  });

  if (DRY_RUN) {
    console.log('[X] DRY_RUN enabled. Thread content:');
    xThread.forEach((t) => console.log('---\n' + t));
    return { posted: false, reason: 'dry-run' };
  }

  console.log('[X] Posting thread...');
  let lastId = null;
  const ids = [];
  for (const tweet of xThread) {
    const payload = lastId ? { text: tweet, reply: { in_reply_to_tweet_id: lastId } } : { text: tweet };
    const r = await client.v2.tweet(payload);
    lastId = r.data.id;
    ids.push(lastId);
    console.log(`[X] posted: ${lastId}`);
  }
  return { posted: true, ids };
}

// --- Discord posting ---
async function postDiscord() {
  if (!DRY_RUN) assertLiveWriteApproved('Discord post');

  const webhook = process.env.DISCORD_WEBHOOK_URL;
  const botToken = process.env.DISCORD_BOT_TOKEN;

  if (DRY_RUN) {
    console.log('[Discord] DRY_RUN enabled. Message:\n' + discordMsg);
    return { posted: false, reason: 'dry-run' };
  }

  if (webhook) {
    console.log('[Discord] Posting via webhook...');
    await fetchJson(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: discordMsg }),
    });
    return { posted: true, mode: 'webhook' };
  }

  if (botToken) {
    if (!DISCORD_CHANNEL_ID) throw new Error('Discord bot mode requires --discord-channel-id or DISCORD_CHANNEL_ID');
    console.log('[Discord] Posting via bot token...');
    await fetchJson(`https://discord.com/api/v10/channels/${DISCORD_CHANNEL_ID}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bot ${botToken}`,
      },
      body: JSON.stringify({ content: discordMsg }),
    });
    return { posted: true, mode: 'bot', channelId: DISCORD_CHANNEL_ID };
  }

  console.log('[Discord] Missing DISCORD_WEBHOOK_URL or DISCORD_BOT_TOKEN; printing message for manual paste.');
  console.log(discordMsg);
  return { posted: false, reason: 'no discord creds' };
}

// --- Telegram posting ---
async function postTelegram() {
  if (!DRY_RUN) assertLiveWriteApproved('Telegram post');

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.log('[Telegram] Missing TELEGRAM_BOT_TOKEN; printing message for manual paste.');
    console.log(telegramMsg);
    return { posted: false, reason: 'no telegram creds' };
  }
  if (!TELEGRAM_CHAT_ID) {
    console.log('[Telegram] Missing --telegram-chat-id or TELEGRAM_CHAT_ID; cannot send automatically.');
    console.log('Message to paste:\n' + telegramMsg);
    return { posted: false, reason: 'missing chat id' };
  }

  if (DRY_RUN) {
    console.log('[Telegram] DRY_RUN enabled. Message:\n' + telegramMsg);
    return { posted: false, reason: 'dry-run' };
  }

  console.log('[Telegram] Sending...');
  await fetchJson(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: telegramMsg }),
  });
  return { posted: true, chatId: TELEGRAM_CHAT_ID };
}

function printMoltbook() {
  console.log('\n[Moltbook] Post text (manual for now):\n');
  console.log(moltbookPost);
}

// --- main ---
(async () => {
  console.log('AgentFi one-shot poster');
  console.log('DRY_RUN=', DRY_RUN);

  // Safety: do not dump secrets.
  const envHints = {
    X: !!(process.env.X_API_KEY && process.env.X_API_SECRET && process.env.X_ACCESS_TOKEN && process.env.X_ACCESS_SECRET),
    DISCORD_WEBHOOK_URL: !!process.env.DISCORD_WEBHOOK_URL,
    DISCORD_BOT_TOKEN: !!process.env.DISCORD_BOT_TOKEN,
    TELEGRAM_BOT_TOKEN: !!process.env.TELEGRAM_BOT_TOKEN,
  };
  console.log('Env present:', envHints);

  const results = {
    x: null,
    discord: null,
    telegram: null,
  };

  try { results.x = await postXThread(); }
  catch (e) { console.error('[X] FAILED:', e.message); results.x = { posted: false, error: e.message }; }

  try { results.discord = await postDiscord(); }
  catch (e) { console.error('[Discord] FAILED:', e.message); results.discord = { posted: false, error: e.message }; }

  try { results.telegram = await postTelegram(); }
  catch (e) { console.error('[Telegram] FAILED:', e.message); results.telegram = { posted: false, error: e.message }; }

  printMoltbook();

  console.log('\nDone. Summary:', JSON.stringify(results, null, 2));
})();
