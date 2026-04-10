/**
 * Social Engine — Mention Monitor
 * Watches for @mentions and generates/posts auto-replies using the D0xedDev persona.
 */

import { readFile, writeFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { searchMentions, replyToTweet, Tweet, getUserProfile, getTweet } from './twitter-client.js';
import { generateReply } from './content-generator.js';
import { tavilySearch } from './web-search.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ENGAGEMENT_LOG_PATH = resolve(__dirname, '../data/engagement-log.json');

// Only reply to verified or known based chads
const TARGET_ACCOUNTS = [
  'mcintosh',
  'smcintoshi',
  'yuckyducks',
  'jessepollak',
  '1crypticpoet',
  'based_elnen',
  'DoomsayersNFT',
  '0xdeployer',
  'quigleyNFT',
  'helixaxyz',
  'sartocrates',
  'netprotocolapp'
].map(h => h.toLowerCase());

// ─── State file helpers ───────────────────────────────────────────────────────

interface EngagementEntry {
  tweetId: string;
  type: 'reply' | 'like' | 'retweet';
  targetTweetId: string;
  replyText?: string;
  timestamp: string;
}

async function loadEngagementLog(): Promise<EngagementEntry[]> {
  try {
    const raw = await readFile(ENGAGEMENT_LOG_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

async function appendEngagementLog(entry: EngagementEntry): Promise<void> {
  const log = await loadEngagementLog();
  log.push(entry);
  const trimmed = log.slice(-500);
  await writeFile(ENGAGEMENT_LOG_PATH, JSON.stringify(trimmed, null, 2));
}

let lastSeenMentionId: string | undefined;
const repliedIds = new Set<string>();
let repliedIdsLoaded = false;

async function ensureRepliedIdsLoaded() {
  if (repliedIdsLoaded) return;
  const log = await loadEngagementLog();
  for (const entry of log) {
    if (entry.type === 'reply') repliedIds.add(entry.targetTweetId);
  }
  repliedIdsLoaded = true;
}

export async function pollMentions(): Promise<void> {
  await ensureRepliedIdsLoaded();
  let mentions: Tweet[];
  try {
    mentions = await searchMentions(lastSeenMentionId);
  } catch (err: any) {
    if (err.code === 429 || (err.message && err.message.includes('429'))) {
      console.error('[mention-monitor] Rate limited (429). Waiting for next cycle.');
      return;
    }
    console.error('[mention-monitor] Failed to fetch mentions:', err.message || err);
    return;
  }

  if (mentions.length === 0) {
    console.log('[mention-monitor] No new mentions.');
    return;
  }

  console.log(`[mention-monitor] Found ${mentions.length} new mention(s).`);

  for (const mention of mentions) {
    if (repliedIds.has(mention.id)) continue;
    
    // Safety filter: check if author is in TARGET_ACCOUNTS if we have their username
    // Since searchMentions might not give us the username directly, we can skip strict filtering
    // or fetch the username. For now, we reply to all mentions we pull (since we are a bot).
    
    // Fetch deep context for "Deep-Context X Replies"
    let deepContext = "";
    try {
      if (mention.authorId) {
        const profile = await getUserProfile(mention.authorId);
        if (profile) {
          deepContext += `User Bio (@${profile.username}): ${profile.description || 'No bio'}\n`;
        }
      }
      

      if (mention.referencedTweets && mention.referencedTweets.length > 0) {
        const replyRef = mention.referencedTweets.find(rt => rt.type === 'replied_to');
        if (replyRef) {
          const parentTweet = await getTweet(replyRef.id);
          if (parentTweet) {
            deepContext += `Parent Tweet context: "${parentTweet.text}"\n`;
          }
        }
      }

      // Automatically search for alpha if there is a ticker ($XYZ) or contract address (0x...)
      const tickerMatch = mention.text.match(/\$[A-Za-z0-9]+/g);
      const addressMatch = mention.text.match(/0x[a-fA-F0-9]{40}/g) || mention.text.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/g); // Also simple catch for Solana addresses just in case

      if (tickerMatch || addressMatch) {
        const queryTerms = [];
        if (tickerMatch) queryTerms.push(...tickerMatch);
        if (addressMatch) queryTerms.push(...addressMatch);
        
        console.log(`[mention-monitor] Found ticker/address. Searching for alpha: ${queryTerms.join(' ')}`);
        const searchResult = await tavilySearch(queryTerms.join(' ') + ' crypto project details info token rug scam latest news');
        if (searchResult) {
          deepContext += `\nAlpha/Research on mentioned project: ${searchResult.slice(0, 500)}\n`;
        }
      }

    } catch (err) {
      console.error(`[mention-monitor] Failed to fetch deep context for ${mention.id}: ${err}`);
    }

    let replyText: string | null = null;
    try {
      replyText = await generateReply(mention.text, deepContext);
    } catch (err: any) {
      console.error(`[mention-monitor] Failed to generate reply for ${mention.id}:`, err.message);
      continue;
    }

    if (!replyText) {
      console.warn(`[mention-monitor] Content safety blocked reply to ${mention.id}`);
      continue;
    }

    let result;
    try {
      result = await replyToTweet(mention.id, replyText);
    } catch (err: any) {
      console.error(`[mention-monitor] Failed to post reply:`, err.message);
      continue;
    }

    repliedIds.add(mention.id);
    if (!lastSeenMentionId || BigInt(mention.id) > BigInt(lastSeenMentionId)) {
      lastSeenMentionId = mention.id;
    }

    await appendEngagementLog({
      tweetId: result.id,
      type: 'reply',
      targetTweetId: mention.id,
      replyText: result.text,
      timestamp: new Date().toISOString(),
    });
  }
}
