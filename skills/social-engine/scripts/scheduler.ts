/**
 * Social Engine — Scheduler
 * Cron-based posting schedule with data-driven topic selection.
 *
 * Post intervals and styles are controlled by env vars:
 *   SOCIAL_POST_INTERVAL_MINUTES (default: 60)
 */

import { readFile, writeFile } from "fs/promises";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { generateTweet, ContentStyle, type GeneratedContent } from "./content-generator.js";
import { PlatformRouter } from "./platform-router.js";
import { getNextTopic } from "./topic-engine.js";
import { circuitBreaker } from "./circuit-breaker.js";
import { killSwitch } from "./kill-switch.js";
import {
  resolveScheduleContext,
  inferScheduleBrief,
  buildSchedulePromptContext,
  type ScheduleContext,
} from "./social-strategy.js";
import {
  buildGlobalAlphaWatchPromptContext,
  type GlobalAlphaCandidate,
} from "./global-alpha-scanner.js";
import { loadWatchlistConfig } from "./watchlist.js";
import { refreshPerformanceMemory } from "./social-learning.js";
import { syncPostedTweetMetrics } from "./social-metrics-sync.js";
import {
  appendVisualMediaAssetReceipt,
  buildMediaAssetReceipt,
  type VisualMediaAssetReceipt,
  type VisualMediaAssetStatus,
} from "./visual-media-assets.js";
import {
  buildFalVisualMediaClient,
  buildFalVisualMediaRuntimeConfig,
} from "./fal-visual-media-client.js";
import {
  generateVisualMedia,
  type VisualMediaGenerationStatus,
  type VisualMediaProviderClient,
} from "./visual-media-provider.js";
import { selectVariant, type ContentVariant } from "./ab-testing.js";

// ─── Per-process visual-media spend budget ───────────────────────────────────
// Guards against runaway paid Fal calls: generation is hard-blocked once the
// process has uploaded `VISUAL_MEDIA_MAX_IMAGES_PER_RUN` images. The Fal client
// gate also refuses calls when the budget < 1, so this is defense-in-depth.
const VISUAL_MEDIA_BUDGET = Math.max(
  0,
  Number(process.env.VISUAL_MEDIA_MAX_IMAGES_PER_RUN ?? "1") || 0,
);
let visualMediaGeneratedThisProcess = 0;

export function getVisualMediaBudgetUsed(): number {
  return visualMediaGeneratedThisProcess;
}

export function isVisualMediaBudgetExhausted(): boolean {
  if (VISUAL_MEDIA_BUDGET < 1) return true;
  return visualMediaGeneratedThisProcess >= VISUAL_MEDIA_BUDGET;
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const POSTED_TWEETS_PATH = resolve(__dirname, "../data/posted-tweets.json");
const VISUAL_MEDIA_ASSETS_PATH = resolve(
  __dirname,
  "../data/visual-media-assets.json",
);

export type SchedulerVisualMediaProviderClient = VisualMediaProviderClient;

export interface SchedulerVisualMediaHandoffOptions {
  receiptsPath?: string;
  provider?: string;
  allowProviderCall?: boolean;
  apiKeyConfigured?: boolean;
  client?: SchedulerVisualMediaProviderClient;
  now?: string | Date;
  maxReceipts?: number;
}

export interface SchedulerVisualMediaHandoffResult {
  status: VisualMediaGenerationStatus;
  receipt?: VisualMediaAssetReceipt;
  reason?: string;
}

export interface SchedulerVisualMediaTimeoutOptions {
  timeoutMs?: number;
  handoff?: () => Promise<SchedulerVisualMediaHandoffResult>;
  onLateResult?: (result: SchedulerVisualMediaHandoffResult) => void;
  onLateError?: (err: unknown) => void;
}

const DEFAULT_VISUAL_MEDIA_HANDOFF_TIMEOUT_MS = 2500;

function isABTestingEnabled(): boolean {
  return process.env.SOCIAL_AB_TEST_ENABLED === "true";
}

function buildABVariantText(content: GeneratedContent): string {
  const hook = content.style === "alpha"
    ? "alpha variant:"
    : content.style === "scam-alert"
      ? "security variant:"
      : content.style === "community"
        ? "community variant:"
        : "builder variant:";
  const candidate = `${hook} ${content.text}`;
  return candidate.length <= 280 ? candidate : `${hook} ${content.topic}`.slice(0, 280);
}

export function maybeSelectABVariant(
  content: GeneratedContent,
  options: { enabled?: boolean; testId?: string; random?: () => number } = {},
): { content: GeneratedContent; variant?: ContentVariant } {
  const enabled = options.enabled ?? isABTestingEnabled();
  if (!enabled) return { content };

  const variant = selectVariant(content.text, buildABVariantText(content), content.style, {
    testId: options.testId,
    random: options.random,
  });

  return {
    content: {
      ...content,
      text: variant.text,
    },
    variant,
  };
}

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
  metrics?: {
    impressions?: number;
    likes?: number;
    shares?: number;
    replies?: number;
  };
  visualPlan?: {
    shouldGenerate: boolean;
    mode: string;
    reason?: string;
    prompt?: string;
    aspectRatio?: string;
    platform?: string;
  };
  visualMediaReceipt?: {
    id: string;
    provider: string;
    status: string;
    assetUrl?: string;
    localPath?: string;
    reason?: string;
  };
  abTest?: {
    testId: string;
    variantId: string;
    variant: "A" | "B";
  };
}

const SCHEDULED_SLOT_MAP: Record<string, ScheduleContext["slotKey"]> = {
  gmbm: "gmbm",
  alpha_1: "global_alpha_watch",
  alpha_2: "global_alpha_watch",
  project_1: "prime_engagement",
  project_2: "prime_engagement",
  late_alpha: "degen_pulse",
};

export interface ScheduledSlot {
  slotId: string;
  slotKey: ScheduleContext["slotKey"];
  dayKey: string;
}

export function parseScheduledSlot(value?: string): ScheduledSlot | null {
  const match = value?.trim().match(/^([a-z0-9_]+):(\d{4}-\d{2}-\d{2})$/);
  const slotKey = match ? SCHEDULED_SLOT_MAP[match[1]] : undefined;
  if (!match || !slotKey) return null;
  return {
    slotId: match[1],
    slotKey,
    dayKey: match[2],
  };
}

export function shouldRunScheduledSlot(
  slot: ScheduledSlot,
  postedTweets: Array<Pick<PostedTweet, "slotKey" | "postedAt" | "dryRun">>,
): boolean {
  return !postedTweets.some(
    (entry) =>
      entry.dryRun === false &&
      entry.slotKey === slot.slotId &&
      entry.postedAt.slice(0, 10) === slot.dayKey,
  );
}

async function loadPostedTweets(): Promise<PostedTweet[]> {
  try {
    const raw = await readFile(POSTED_TWEETS_PATH, "utf-8");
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

function mapVisualMediaStatus(
  status: VisualMediaGenerationStatus,
): VisualMediaAssetStatus {
  return status;
}

function buildVisualPlanId(content: GeneratedContent): string {
  const seed = [content.generatedAt, content.topic, content.style]
    .filter(Boolean)
    .join("-");
  return `scheduled-${seed || Date.now().toString()}`;
}

export async function maybeGenerateVisualMediaForContent(
  content: GeneratedContent,
  options: SchedulerVisualMediaHandoffOptions = {},
): Promise<SchedulerVisualMediaHandoffResult> {
  const plan = content.visualPlan;
  if (!plan) {
    return {
      status: "skipped",
      reason: "Content does not include a visual plan.",
    };
  }

  const runtimeConfig = buildFalVisualMediaRuntimeConfig(process.env);
  const allowProviderCall = options.allowProviderCall ?? runtimeConfig.allowProviderCall;
  const apiKeyConfigured = options.apiKeyConfigured ?? runtimeConfig.apiKeyConfigured;
  const provider = options.provider ?? runtimeConfig.provider;

  // Runtime gate BEFORE the spend cap: when the provider call is not allowed, let
  // generateVisualMedia return its precise "blocked" receipt instead of reporting a
  // misleading "budget exhausted" for a call that could never happen anyway.
  // Hard spend-cap: never exceed VISUAL_MEDIA_MAX_IMAGES_PER_RUN paid calls.
  if (allowProviderCall === true && isVisualMediaBudgetExhausted()) {
    return {
      status: "skipped",
      reason: `Visual media budget exhausted (${VISUAL_MEDIA_BUDGET}/process). Skipping generation.`,
    };
  }

  const client =
    options.client ??
    (allowProviderCall
      ? buildFalVisualMediaClient({
          apiKey: process.env.FAL_AI_API_KEY ?? "",
          modelId: runtimeConfig.modelId,
        })
      : undefined);

  const result = await generateVisualMedia(plan, {
    provider,
    allowProviderCall,
    apiKeyConfigured,
    client,
  });
  const runtimeReason = options.allowProviderCall === undefined ? runtimeConfig.reason : undefined;
  const resultReason = result.reason?.trim().length
    ? runtimeReason
      ? `${result.reason} ${runtimeReason}`
      : result.reason
    : runtimeReason;

  if (!result.prompt) {
    return {
      status: result.status,
      reason: resultReason,
    };
  }

  const receipt = buildMediaAssetReceipt(
    {
      visualPlanId: buildVisualPlanId(content),
      provider: result.provider,
      status: mapVisualMediaStatus(result.status),
      prompt: result.prompt,
      assetUrl: result.assetUrl,
      localPath: result.localPath,
      platform: plan.platform,
      aspectRatio: plan.aspectRatio,
      width: result.width,
      height: result.height,
      reason: resultReason,
    },
    { now: options.now },
  );

  await appendVisualMediaAssetReceipt(
    options.receiptsPath ?? VISUAL_MEDIA_ASSETS_PATH,
    receipt,
    options.maxReceipts ?? 500,
  );

  // Account for the spend budget only on a real generated asset.
  if (result.status === "generated" && (result.assetUrl || result.localPath)) {
    visualMediaGeneratedThisProcess += 1;
  }

  return {
    status: result.status,
    receipt,
    reason: resultReason,
  };
}

export async function maybeGenerateVisualMediaForContentWithTimeout(
  content: GeneratedContent,
  options: SchedulerVisualMediaTimeoutOptions = {},
): Promise<SchedulerVisualMediaHandoffResult> {
  const timeoutMs = Math.max(0, options.timeoutMs ?? DEFAULT_VISUAL_MEDIA_HANDOFF_TIMEOUT_MS);
  const handoff = options.handoff ?? (() => maybeGenerateVisualMediaForContent(content));
  let settled = false;

  const handoffPromise = handoff()
    .then((result) => {
      settled = true;
      return result;
    })
    .catch((err) => {
      settled = true;
      throw err;
    });

  if (timeoutMs === 0) {
    handoffPromise.then(options.onLateResult).catch(options.onLateError);
    return {
      status: "skipped",
      reason: "Visual media handoff deferred so text posting can continue.",
    };
  }

  const timeoutPromise = new Promise<SchedulerVisualMediaHandoffResult>((resolve) => {
    setTimeout(() => {
      if (!settled) {
        handoffPromise.then(options.onLateResult).catch(options.onLateError);
        resolve({
          status: "skipped",
          reason: `Visual media handoff exceeded ${timeoutMs}ms and was deferred so text posting can continue.`,
        });
      }
    }, timeoutMs);
  });

  return Promise.race([handoffPromise, timeoutPromise]);
}

// ─── Global alpha scanner prompt bridge ───────────────────────────────────────

export async function buildGlobalAlphaSchedulerPromptContext(
  scheduleContext: Pick<ScheduleContext, "slotKey">,
  candidates: GlobalAlphaCandidate[] = [],
): Promise<string> {
  if (scheduleContext.slotKey !== "global_alpha_watch" || candidates.length === 0) {
    return "";
  }

  try {
    const watchlist = await loadWatchlistConfig();
    return buildGlobalAlphaWatchPromptContext(scheduleContext, candidates, {
      watchlist,
      maxItems: 5,
    });
  } catch (err) {
    console.warn(
      "[scheduler] Global alpha scanner prompt unavailable:",
      (err as Error).message,
    );
    return "";
  }
}

// ─── Core post action ─────────────────────────────────────────────────────────

/**
 * Generate and post a single scheduled tweet.
 */
export async function runScheduledPost(): Promise<void> {
  // ── Kill switch check ──
  if (await killSwitch.isKilled()) {
    console.log("[scheduler] Kill switch is active — skipping post");
    return;
  }

  // ── Circuit breaker check ──
  if (await circuitBreaker.isTripped()) {
    console.log("[scheduler] Circuit breaker is tripped — skipping post");
    return;
  }

  const scheduledSlot = parseScheduledSlot(process.env.SOCIAL_SCHEDULED_SLOT);
  const postedTweets = await loadPostedTweets();
  if (scheduledSlot && !shouldRunScheduledSlot(scheduledSlot, postedTweets)) {
    console.log(
      `[scheduler] Slot ${scheduledSlot.slotId}:${scheduledSlot.dayKey} already posted live — skipping duplicate`,
    );
    return;
  }

  const learning = await refreshPerformanceMemory({
    fetchLiveMetrics: async () => {
      const { getRecentTweetMetrics } = await import("./twitter-client.js");
      const syncResult = await syncPostedTweetMetrics({
        fetchLiveMetrics: () => getRecentTweetMetrics(10),
      });
      return syncResult.performanceEntries;
    },
  });
  const scheduleContext = resolveScheduleContext(
    scheduledSlot ? { slotKey: scheduledSlot.slotKey } : undefined,
  );
  const scheduleBrief = inferScheduleBrief(scheduleContext);
  const schedulePromptContext = buildSchedulePromptContext(
    scheduleContext,
    scheduleBrief,
  );
  const globalAlphaScannerPromptContext = await buildGlobalAlphaSchedulerPromptContext(
    scheduleContext,
  );
  const recentTopics = postedTweets
    .slice(-12)
    .map((entry) => entry.topic)
    .filter((candidate): candidate is string => Boolean(candidate?.trim()));
  const topicSelection = await getNextTopic({
    preferredStyle: scheduleBrief.style,
    avoidTopics: learning.insights.recommendations.avoidTopics,
    reduceTopics: learning.insights.recommendations.reduceTopics,
    recentTopics,
  });
  const { topic, style, source, fatigueScore, fatigueReason } = topicSelection;
  const fatigueContext = [
    fatigueScore !== undefined ? `Selected topic freshness score: ${fatigueScore}/100.` : "",
    fatigueReason ? `Selected topic was still marked ${fatigueReason}; force a substantially new angle.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const compositePromptContext = [
    schedulePromptContext,
    globalAlphaScannerPromptContext,
    `Learning context: ${learning.insights.promptContext}`,
    fatigueContext,
  ].filter(Boolean).join("\n\n");

  console.log(
    `[scheduler] Generating ${style} tweet about: "${topic}" (source: ${source}, slot: ${scheduleContext.slotKey})`,
  );

  let content;
  try {
    content = await generateTweet(topic, style, {
      promptContext: compositePromptContext,
      recentTopics,
      reduceTopics: [
        ...learning.insights.recommendations.reduceTopics,
        ...learning.insights.recommendations.avoidTopics,
      ],
    });
  } catch (err) {
    console.error(
      "[scheduler] Content generation failed:",
      (err as Error).message,
    );
    return;
  }

  if (!content) {
    console.warn(
      "[scheduler] Content safety filter blocked the generated tweet.",
    );
    circuitBreaker.recordBlock().catch(console.error);
    return;
  }

  let selectedContent = content;
  let selectedABVariant: ContentVariant | undefined;
  try {
    const abSelection = maybeSelectABVariant(content);
    selectedContent = abSelection.content;
    selectedABVariant = abSelection.variant;
    if (selectedABVariant) {
      console.log(
        `[scheduler] A/B test ${selectedABVariant.testId} selected variant ${selectedABVariant.variant}`,
      );
    }
  } catch (err) {
    console.warn(
      "[scheduler] A/B variant selection failed — posting original content:",
      (err as Error).message,
    );
  }

  let mediaHandoff: SchedulerVisualMediaHandoffResult | undefined;
  try {
    mediaHandoff = await maybeGenerateVisualMediaForContentWithTimeout(selectedContent, {
      onLateResult: (lateHandoff) => {
        if (lateHandoff.receipt) {
          console.log(
            `[scheduler] Visual media ${lateHandoff.status} completed after text post: ${lateHandoff.receipt.id}`,
          );
        }
      },
      onLateError: (err) => {
        console.warn(
          "[scheduler] Deferred visual media handoff failed after text post:",
          (err as Error).message,
        );
      },
    });
    if (mediaHandoff.receipt) {
      console.log(
        `[scheduler] Visual media ${mediaHandoff.status}: ${mediaHandoff.receipt.id}`,
      );
    } else if (mediaHandoff.reason) {
      console.log(`[scheduler] ${mediaHandoff.reason}`);
    }
  } catch (err) {
    console.warn(
      "[scheduler] Visual media handoff failed without blocking text post:",
      (err as Error).message,
    );
  }

  let result;
  try {
    const router = new PlatformRouter();
    const crossPostResult = await router.crossPost(selectedContent.text, {
      visualMediaReceipt: mediaHandoff?.receipt,
      approvalScope: 'scheduled-routine-post',
    });
    // Use primary result (first successful platform, or first overall)
    const primary =
      crossPostResult.results.find((r) => r.success) ??
      crossPostResult.results[0];
    if (!primary || !primary.success || crossPostResult.successCount === 0) {
      console.warn(
        "[scheduler] Cross-post failed on all enabled platforms — skipping post log.",
      );
      return;
    }
    const platformPostIds = Object.fromEntries(
      crossPostResult.results
        .filter((entry) => entry.success && entry.postId)
        .map((entry) => [entry.platform, entry.postId as string]),
    );
    const primaryMetrics =
      "metrics" in primary && primary.metrics ? primary.metrics : undefined;
    result = {
      id: primary.postId ?? `multi-${Date.now()}`,
      text: selectedContent.text,
      dryRun: process.env.SOCIAL_DRY_RUN !== "false",
      platformPostIds,
      metrics: primaryMetrics,
    };
  } catch (err) {
    console.error("[scheduler] Failed to cross-post:", (err as Error).message);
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
    slotKey: scheduledSlot?.slotId ?? scheduleContext.slotKey,
    audienceState: scheduleContext.audienceState,
    learningPromptContext: learning.insights.promptContext,
    schedulePromptContext,
    platformPostIds: result.platformPostIds,
    metrics: result.metrics,
    visualPlan: selectedContent.visualPlan,
    ...(selectedABVariant
      ? {
          abTest: {
            testId: selectedABVariant.testId,
            variantId: selectedABVariant.id,
            variant: selectedABVariant.variant,
          },
        }
      : {}),
    ...(mediaHandoff?.receipt
      ? {
          visualMediaReceipt: {
            id: mediaHandoff.receipt.id,
            provider: mediaHandoff.receipt.provider,
            status: mediaHandoff.receipt.status,
            assetUrl: mediaHandoff.receipt.assetUrl,
            localPath: mediaHandoff.receipt.localPath,
            reason: mediaHandoff.receipt.reason,
          },
        }
      : {}),
  });

  console.log(
    `[scheduler] Posted (${result.dryRun ? "DRY RUN" : "LIVE"}) [${style}] (${source}): "${result.text}"`,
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

  console.log(
    `[scheduler] Starting — posting every ${Math.round(ms / 60_000)} minute(s)`,
  );

  // Post on schedule. The social-engine.ts orchestrator fires an immediate post
  // on startup; subsequent posts follow the interval.
  const timer = setInterval(() => {
    runScheduledPost().catch(console.error);
  }, ms);

  // Keep the production social engine alive by default. Tests or one-shot scripts
  // can opt into unref so the interval does not hold the Node process open.
  if (process.env.SOCIAL_TIMER_UNREF === "true" && timer.unref) timer.unref();
  return timer;
}
