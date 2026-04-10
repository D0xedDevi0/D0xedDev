import { readFile, writeFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { fetchMentions, replyToCast, Cast } from './farcaster-client.js';
import { generateReply } from './content-generator.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FC_ENGAGEMENT_LOG_PATH = resolve(__dirname, '../data/fc-engagement-log.json');

const OUR_FID = 1023346;

interface FCEngagementEntry {
  hash: string;
  type: 'reply' | 'like' | 'recast';
  targetHash: string;
  replyText?: string;
  timestamp: string;
}

async function loadFcEngagementLog(): Promise<FCEngagementEntry[]> {
  try {
    const raw = await readFile(FC_ENGAGEMENT_LOG_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

async function appendFcEngagementLog(entry: FCEngagementEntry): Promise<void> {
  const log = await loadFcEngagementLog();
  log.push(entry);
  const trimmed = log.slice(-500);
  await writeFile(FC_ENGAGEMENT_LOG_PATH, JSON.stringify(trimmed, null, 2));
}

const repliedHashes = new Set<string>();
let repliedHashesLoaded = false;

async function ensureRepliedHashesLoaded() {
  if (repliedHashesLoaded) return;
  const log = await loadFcEngagementLog();
  for (const entry of log) {
    if (entry.type === 'reply') repliedHashes.add(entry.targetHash);
  }
  repliedHashesLoaded = true;
}

export async function pollFarcasterMentions(): Promise<void> {
  await ensureRepliedHashesLoaded();
  let mentions: Cast[];
  try {
    mentions = await fetchMentions(OUR_FID, 20);
  } catch (err: any) {
    console.error('[farcaster-monitor] Failed to fetch mentions:', err.message || err);
    return;
  }

  if (mentions.length === 0) {
    console.log('[farcaster-monitor] No new mentions.');
    return;
  }

  let newMentionsFound = false;

  for (const mention of mentions) {
    if (repliedHashes.has(mention.hash)) continue;
    newMentionsFound = true;
    
    // Farcaster deep context (for parity with X)
    // Could fetch parent cast if we wanted, but let's keep it simple for now or just pass mention text.
    let replyText: string | null = null;
    try {
      replyText = await generateReply(mention.text, "(Farcaster Reply) Reply to this user dropping alpha on Farcaster.");
    } catch (err: any) {
      console.error(`[farcaster-monitor] Failed to generate reply for ${mention.hash}:`, err.message);
      continue;
    }

    if (!replyText) {
      console.warn(`[farcaster-monitor] Content safety blocked reply to ${mention.hash}`);
      continue;
    }

    let result;
    try {
      result = await replyToCast(mention.hash, replyText);
    } catch (err: any) {
      console.error(`[farcaster-monitor] Failed to post reply:`, err.message);
      continue;
    }

    repliedHashes.add(mention.hash);

    await appendFcEngagementLog({
      hash: result.hash,
      type: 'reply',
      targetHash: mention.hash,
      replyText: result.text,
      timestamp: new Date().toISOString(),
    });
  }

  if (!newMentionsFound) {
    console.log('[farcaster-monitor] Polled successfully. Mentions already handled.');
  }
}
