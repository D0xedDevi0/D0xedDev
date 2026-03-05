/**
 * Social Engine — Scheduler
 * Cron-based posting schedule with topic rotation and style variety.
 *
 * Post intervals and styles are controlled by env vars:
 *   SOCIAL_POST_INTERVAL_MINUTES (default: 60)
 */

import { readFile, writeFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { generateTweet, ContentStyle } from './content-generator.js';
import { PlatformRouter } from './platform-router.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const POSTED_TWEETS_PATH = resolve(__dirname, '../data/posted-tweets.json');

// ─── Topic + style rotation ───────────────────────────────────────────────────

interface TopicEntry {
  topic: string;
  style: ContentStyle;
}

const TOPIC_ROTATION: TopicEntry[] = [
  { topic: 'Base L2 growing faster than any other L2', style: 'community' },
  { topic: 'Why on-chain AI agents are inevitable on Base', style: 'alpha' },
  { topic: 'Building in public is the only way to build', style: 'shitpost' },
  { topic: 'Aerodrome Finance ve(3,3) tokenomics deep dive', style: 'alpha' },
  { topic: 'Latest rug pull patterns to watch for', style: 'scam-alert' },
  { topic: 'x402 micropayments — pay-per-API on Base', style: 'alpha' },
  { topic: 'GM to all the based builders out there', style: 'community' },
  { topic: 'TypeScript is actually amazing for blockchain dev', style: 'shitpost' },
  { topic: 'Base TVL milestones and what they mean', style: 'alpha' },
  { topic: 'Why DeFi needs better scam detection AI', style: 'community' },
];

let topicIndex = 0;

function nextTopic(): TopicEntry {
  const entry = TOPIC_ROTATION[topicIndex % TOPIC_ROTATION.length];
  topicIndex = (topicIndex + 1) % TOPIC_ROTATION.length;
  return entry;
}

// ─── Posted tweets log ────────────────────────────────────────────────────────

interface PostedTweet {
  id: string;
  text: string;
  style: ContentStyle;
  topic: string;
  postedAt: string;
  dryRun: boolean;
}

async function loadPostedTweets(): Promise<PostedTweet[]> {
  try {
    const raw = await readFile(POSTED_TWEETS_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

async function appendPostedTweet(entry: PostedTweet): Promise<void> {
  const tweets = await loadPostedTweets();
  tweets.push(entry);
  // Keep last 1000 tweets for dedup and analytics
  const trimmed = tweets.slice(-1000);
  await writeFile(POSTED_TWEETS_PATH, JSON.stringify(trimmed, null, 2));
}

// ─── Core post action ─────────────────────────────────────────────────────────

/**
 * Generate and post a single scheduled tweet.
 */
export async function runScheduledPost(): Promise<void> {
  const { topic, style } = nextTopic();

  console.log(`[scheduler] Generating ${style} tweet about: "${topic}"`);

  let content;
  try {
    content = await generateTweet(topic, style);
  } catch (err) {
    console.error('[scheduler] Content generation failed:', (err as Error).message);
    return;
  }

  if (!content) {
    console.warn('[scheduler] Content safety filter blocked the generated tweet.');
    return;
  }

  let result;
  try {
    const router = new PlatformRouter();
    const crossPostResult = await router.crossPost(content.text);
    // Use primary result (first successful platform, or first overall)
    const primary = crossPostResult.results.find((r) => r.success) ?? crossPostResult.results[0];
    if (!primary) {
      console.warn('[scheduler] No platforms were configured or available — skipping post.');
      return;
    }
    result = {
      id: primary?.postId ?? `multi-${Date.now()}`,
      text: content.text,
      dryRun: process.env.SOCIAL_DRY_RUN !== 'false',
    };
  } catch (err) {
    console.error('[scheduler] Failed to cross-post:', (err as Error).message);
    return;
  }

  await appendPostedTweet({
    id: result.id,
    text: result.text,
    style,
    topic,
    postedAt: new Date().toISOString(),
    dryRun: result.dryRun,
  });

  console.log(
    `[scheduler] Posted (${result.dryRun ? 'DRY RUN' : 'LIVE'}) [${style}]: "${result.text}"`,
  );
}

// ─── Scheduler loop ───────────────────────────────────────────────────────────

/**
 * Start the posting scheduler.
 * @param intervalMs - Interval between posts in milliseconds
 */
export function startScheduler(intervalMs?: number): NodeJS.Timeout {
  const minutes = Number(process.env.SOCIAL_POST_INTERVAL_MINUTES ?? 60);
  const ms = intervalMs ?? minutes * 60 * 1000;

  console.log(`[scheduler] Starting — posting every ${Math.round(ms / 60_000)} minute(s)`);

  // Post on schedule. The social-engine.ts orchestrator fires an immediate post
  // on startup; subsequent posts follow the interval.
  const timer = setInterval(() => {
    runScheduledPost().catch(console.error);
  }, ms);

  if (timer.unref) timer.unref();
  return timer;
}
