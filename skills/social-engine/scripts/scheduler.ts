/**
 * Social Engine — Scheduler
 * Cron-based posting schedule with data-driven topic selection.
 *
 * Post intervals and styles are controlled by env vars:
 *   SOCIAL_POST_INTERVAL_MINUTES (default: 60)
 */

import { readFile, writeFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { generateTweet, ContentStyle } from './content-generator.js';
import { PlatformRouter } from './platform-router.js';
import { getNextTopic } from './topic-engine.js';
import { circuitBreaker } from './circuit-breaker.js';
import { killSwitch } from './kill-switch.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const POSTED_TWEETS_PATH = resolve(__dirname, '../data/posted-tweets.json');

// ─── Posted tweets log ────────────────────────────────────────────────────────

interface PostedTweet {
  id: string;
  text: string;
  style: ContentStyle;
  topic: string;
  source: string;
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
  // ── Kill switch check ──
  if (await killSwitch.isKilled()) {
    console.log('[scheduler] Kill switch is active — skipping post');
    return;
  }

  // ── Circuit breaker check ──
  if (await circuitBreaker.isTripped()) {
    console.log('[scheduler] Circuit breaker is tripped — skipping post');
    return;
  }

  const { topic, style, source } = await getNextTopic();

  console.log(`[scheduler] Generating ${style} tweet about: "${topic}" (source: ${source})`);

  let content;
  try {
    content = await generateTweet(topic, style);
  } catch (err) {
    console.error('[scheduler] Content generation failed:', (err as Error).message);
    return;
  }

  if (!content) {
    console.warn('[scheduler] Content safety filter blocked the generated tweet.');
    circuitBreaker.recordBlock().catch(console.error);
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

  circuitBreaker.recordSuccess().catch(console.error);

  await appendPostedTweet({
    id: result.id,
    text: result.text,
    style,
    topic,
    source,
    postedAt: new Date().toISOString(),
    dryRun: result.dryRun,
  });

  console.log(
    `[scheduler] Posted (${result.dryRun ? 'DRY RUN' : 'LIVE'}) [${style}] (${source}): "${result.text}"`,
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
