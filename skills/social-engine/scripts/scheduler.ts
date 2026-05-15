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
import {
  resolveScheduleContext,
  inferScheduleBrief,
  buildSchedulePromptContext,
} from './social-strategy.js';
import { refreshPerformanceMemory } from './social-learning.js';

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
  slotKey?: string;
  audienceState?: string;
  learningPromptContext?: string;
  schedulePromptContext?: string;
  platformPostIds?: Record<string, string>;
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

  const learning = await refreshPerformanceMemory({
    fetchLiveMetrics: async () => {
      const { getRecentTweetMetrics } = await import('./twitter-client.js');
      const metrics = await getRecentTweetMetrics(10);
      if (metrics.length === 0) {
        return [];
      }

      const postedTweets = await loadPostedTweets();
      const postedById = new Map<string, PostedTweet>();
      for (const entry of postedTweets) {
        postedById.set(entry.id, entry);
        if (entry.platformPostIds?.twitter) {
          postedById.set(entry.platformPostIds.twitter, entry);
        }
      }

      return metrics
        .map((metric) => {
          const posted = postedById.get(metric.tweetId);
          if (!posted?.topic || !posted.style) {
            return null;
          }
          return {
            id: metric.tweetId,
            topic: posted.topic,
            style: posted.style,
            createdAt: posted.postedAt,
            source: posted.source,
            text: posted.text,
            metrics: {
              impressions: metric.impressions,
              likes: metric.likes,
              shares: metric.shares,
              replies: metric.replies,
            },
          };
        })
        .filter(Boolean);
    },
  });
  const scheduleContext = resolveScheduleContext();
  const scheduleBrief = inferScheduleBrief(scheduleContext);
  const schedulePromptContext = buildSchedulePromptContext(
    scheduleContext,
    scheduleBrief,
  );
  const topicSelection = await getNextTopic({
    preferredStyle: scheduleBrief.style,
    avoidTopics: learning.insights.recommendations.avoidTopics,
  });
  const { topic, style, source } = topicSelection;

  const compositePromptContext = [
    schedulePromptContext,
    `Learning context: ${learning.insights.promptContext}`,
  ].join('\n\n');

  console.log(
    `[scheduler] Generating ${style} tweet about: "${topic}" (source: ${source}, slot: ${scheduleContext.slotKey})`,
  );

  let content;
  try {
    content = await generateTweet(topic, style, {
      promptContext: compositePromptContext,
    });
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
    if (!primary || !primary.success || crossPostResult.successCount === 0) {
      console.warn('[scheduler] Cross-post failed on all enabled platforms — skipping post log.');
      return;
    }
    const platformPostIds = Object.fromEntries(
      crossPostResult.results
        .filter((entry) => entry.success && entry.postId)
        .map((entry) => [entry.platform, entry.postId as string]),
    );
    result = {
      id: primary.postId ?? `multi-${Date.now()}`,
      text: content.text,
      dryRun: process.env.SOCIAL_DRY_RUN !== 'false',
      platformPostIds,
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
    slotKey: scheduleContext.slotKey,
    audienceState: scheduleContext.audienceState,
    learningPromptContext: learning.insights.promptContext,
    schedulePromptContext,
    platformPostIds: result.platformPostIds,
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

  // Keep the production social engine alive by default. Tests or one-shot scripts
  // can opt into unref so the interval does not hold the Node process open.
  if (process.env.SOCIAL_TIMER_UNREF === 'true' && timer.unref) timer.unref();
  return timer;
}
