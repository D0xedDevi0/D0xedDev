/**
 * Social Engine — Mention Monitor
 * Watches for @mentions and generates/posts auto-replies using the D0xedDev persona.
 *
 * Run continuously or call pollMentions() on a schedule.
 */

import { constants } from "fs";
import { mkdir, open, readFile, unlink, writeFile } from "fs/promises";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import {
  searchMentions,
  fetchConversationTweets,
  replyToTweet,
  retweet,
  Tweet,
} from "./twitter-client.js";
import { generateReply } from "./content-generator.js";
import {
  buildEnhancedReplyContext,
  hasUnanalyzedMentionLinks,
  mediaNeedsVisualAnalysis,
  shouldAutoReplyToMention,
  shouldEscalateMention,
} from "./reply-strategy.js";
import type { ReplyMediaContext } from "./reply-strategy.js";
import {
  formatBasedNukemContext,
  screenMentionWithBasedNukem,
} from "./based-nukem-screener.js";
import { analyzeMediaVibe } from "./media-vibe-analyzer.js";
import {
  canPollTwitterMentions,
  getSocialRuntimeDiagnostics,
} from "./social-runtime.js";
import {
  findWatchlistLaneForHandle,
  loadWatchlistConfig,
  promoteHandlesToWatchlistFile,
} from "./watchlist.js";
import { killSwitch } from "./kill-switch.js";
import { circuitBreaker } from "./circuit-breaker.js";
import type { ReplyQueueItem } from "../../../app/api/admin/social/queue-model.js";
import * as queueModel from "../../../app/api/admin/social/queue-model.js";
import {
  analyzeTrustedCuratorMention,
  formatTrustedCuratorSignal,
  parseHandleList,
} from "./trusted-curator.js";
import {
  analyzeLinksFromText,
  type HyperLinkAnalysis,
  type HyperThreadTweet,
} from "./hyper-context.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ENGAGEMENT_LOG_PATH = resolve(__dirname, "../data/engagement-log.json");
const MENTION_CLAIMS_DIR = resolve(__dirname, "../data/mention-claims");
const REPO_ROOT = resolve(__dirname, "../../..");
const NUMERIC_TWEET_ID_PATTERN = /^\d+$/;

// ─── State file helpers ───────────────────────────────────────────────────────

interface EngagementEntry {
  tweetId: string;
  type: "reply" | "like" | "retweet" | "escalated" | "skipped";
  targetTweetId: string;
  replyText?: string;
  timestamp: string;
  reason?: string;
  context?: string;
}

async function loadEngagementLog(): Promise<EngagementEntry[]> {
  try {
    const raw = await readFile(ENGAGEMENT_LOG_PATH, "utf-8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

async function appendEngagementLog(entry: EngagementEntry): Promise<void> {
  const log = await loadEngagementLog();
  log.push(entry);
  // Keep last 500 entries
  const trimmed = log.slice(-500);
  await writeFile(ENGAGEMENT_LOG_PATH, JSON.stringify(trimmed, null, 2));
}

export async function getRecentReplyTexts(limit = 12): Promise<string[]> {
  const log = await loadEngagementLog();
  return log
    .filter(
      (entry) => entry.type === "reply" && typeof entry.replyText === "string",
    )
    .slice(-Math.max(1, limit))
    .map((entry) => entry.replyText as string)
    .reverse();
}

// Track the last mention ID seen so we don't re-process
let lastSeenMentionId: string | undefined =
  process.env.SOCIAL_LAST_SEEN_MENTION_ID;
// Track already-replied tweet IDs — seeded from engagement log on first poll
// to avoid re-replies after process restart.
const repliedIds = new Set<string>();
let repliedIdsLoaded = false;
// Track whether a poll is already running so interval ticks cannot process the
// same mention concurrently when generation/posting takes longer than the poll interval.
let pollInFlight = false;

// On cold start, avoid replying to an old backlog unless explicitly enabled.
// The first successful poll seeds the cursor to the newest mention and only future
// mentions are eligible for auto-reply.
let coldStartSeeded = false;

function killSwitchAllowsReadOnlyPolls(): boolean {
  return process.env.SOCIAL_ALLOW_MENTION_POLL_WHEN_KILLED === "true";
}

function isReadOnlyListenerMode(): boolean {
  return (
    process.env.SOCIAL_LISTENER_ONLY === "true" ||
    killSwitchAllowsReadOnlyPolls()
  );
}

function trustedCuratorAutoRepostEnabled(): boolean {
  return process.env.SOCIAL_TRUSTED_CURATOR_AUTO_REPOST === "true";
}

function getTrustedCuratorHandles(): string[] {
  return parseHandleList(process.env.SOCIAL_TRUSTED_CURATOR_HANDLES, [
    "d0xb00m",
    "smcintoshi",
  ]);
}

function getSelfMentionHandles(): string[] {
  return parseHandleList(process.env.SOCIAL_SELF_HANDLES, [
    "D0xedDevi0",
    "D0xedDev",
  ]);
}

export function buildMentionMediaContext(
  mention: Tweet,
): ReplyMediaContext[] | undefined {
  const media = (mention.media ?? []).map((item) => ({
    kind: item.type,
    source: "mention" as const,
    tweetId: mention.id,
    altText: item.altText,
    previewImageUrl: item.previewImageUrl,
    url: item.url,
    durationMs: item.durationMs,
  }));
  return media.length > 0 ? media : undefined;
}

export type ConversationThreadFetcher = (
  conversationId: string,
) => Promise<Tweet[]>;

export async function fetchThreadTweetsForMention(
  mention: Tweet,
  fetcher?: ConversationThreadFetcher,
): Promise<HyperThreadTweet[]> {
  if (!mention.conversationId || !fetcher) return [];
  try {
    const tweets = await fetcher(mention.conversationId);
    return tweets.slice(-6).map((tweet) => ({
      id: tweet.id,
      text: tweet.text,
      ...(tweet.authorUsername ? { authorHandle: tweet.authorUsername } : {}),
      ...(tweet.createdAt ? { createdAt: tweet.createdAt } : {}),
    }));
  } catch (err) {
    console.warn(
      `[mention-monitor] Thread fetch failed for conversation ${mention.conversationId}: ${(err as Error).message}`,
    );
    return [];
  }
}

export function buildReviewQueueItemFromMention(
  mention: Tweet,
  input: {
    reason: string;
    context: string;
    proposedReply?: string;
    now?: string;
  },
): ReplyQueueItem {
  const now = input.now ?? new Date().toISOString();
  const reason =
    sanitizeMentionText(input.reason).slice(0, 120) || "human_review_required";
  return {
    id: `mention-${mention.id}-${reason}`,
    mentionId: mention.id,
    mentionAuthor: mention.authorUsername ?? "unknown",
    mentionText: sanitizeMentionText(mention.text),
    proposedReply:
      input.proposedReply?.trim() ||
      "Needs human visual/context review before D0xedDev replies publicly.",
    riskFlags: [reason],
    styleTag: reason.includes("media") ? "media-review" : "human-review",
    confidence: 0,
    status: "pending",
    createdAt: now,
    updatedAt: now,
    source: "mention-monitor",
    reviewReason: reason,
    context: input.context.slice(0, 4000),
    media: buildMentionMediaContext(mention)?.map((item) => ({
      kind: item.kind,
      ...(item.source ? { source: item.source } : {}),
      ...(item.tweetId ? { tweetId: item.tweetId } : {}),
      ...(item.altText ? { altText: item.altText } : {}),
      ...(item.visualDescription
        ? { visualDescription: item.visualDescription }
        : {}),
      ...(item.previewImageUrl
        ? { previewImageUrl: item.previewImageUrl }
        : {}),
      ...(item.url ? { url: item.url } : {}),
      ...(item.durationMs ? { durationMs: item.durationMs } : {}),
    })),
    thread: {
      ...(mention.conversationId
        ? { conversationId: mention.conversationId }
        : {}),
      ...(mention.referencedTweetIds?.length
        ? { referencedTweetIds: mention.referencedTweetIds }
        : {}),
    },
  };
}

type QueueModelRuntime = typeof queueModel & { default?: typeof queueModel };

function getQueueModelRuntime(): typeof queueModel {
  return ((queueModel as QueueModelRuntime).default ??
    queueModel) as typeof queueModel;
}

export function getReviewQueuePath(): string {
  return getQueueModelRuntime().resolveReplyQueuePath(REPO_ROOT);
}

async function appendMentionToReviewQueue(item: ReplyQueueItem): Promise<void> {
  const runtime = getQueueModelRuntime();
  const reviewQueuePath = getReviewQueuePath();
  const queue = await runtime.readReplyQueue(reviewQueuePath);
  const existingIndex = queue.items.findIndex(
    (candidate) => candidate.id === item.id,
  );
  const items =
    existingIndex >= 0
      ? queue.items.map((candidate, index) =>
          index === existingIndex ? item : candidate,
        )
      : [item, ...queue.items];
  await runtime.writeReplyQueue(reviewQueuePath, { ...queue, items });
}

export function deriveLastSeenMentionCursor(
  log: EngagementEntry[],
): string | undefined {
  let newest: string | undefined;
  for (const entry of log) {
    if (
      entry.type !== "reply" &&
      entry.type !== "escalated" &&
      entry.type !== "skipped"
    ) {
      continue;
    }

    const candidate = entry.targetTweetId;
    if (!candidate || !NUMERIC_TWEET_ID_PATTERN.test(candidate)) continue;
    if (!newest || isSameOrOlderTweetId(newest, candidate)) {
      newest = candidate;
    }
  }
  return newest;
}

export function resolveLastSeenMentionCursor(
  configuredCursor: string | undefined,
  log: EngagementEntry[],
): string | undefined {
  if (configuredCursor && NUMERIC_TWEET_ID_PATTERN.test(configuredCursor)) {
    return configuredCursor;
  }
  return deriveLastSeenMentionCursor(log);
}

interface TwitterApiProblemLike {
  code?: number;
  data?: {
    errors?: Array<{
      message?: string;
      parameters?: Record<string, unknown>;
    }>;
  };
}

/**
 * X recent search only accepts since_id values inside its rolling archive.
 * Recognize that specific 400 so the monitor can recover without hiding other
 * invalid requests behind a cursor reset.
 */
export function isExpiredRecentSearchCursorError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const problem = error as TwitterApiProblemLike;
  if (problem.code !== 400 || !Array.isArray(problem.data?.errors)) return false;

  return problem.data.errors.some((item) => {
    const parameters = item.parameters;
    const targetsSinceId =
      parameters !== undefined &&
      Object.prototype.hasOwnProperty.call(parameters, "since_id");
    const message = item.message ?? "";
    return (
      targetsSinceId &&
      /must be a tweet id created after|larger than/i.test(message)
    );
  });
}

function boundedDiagnostic(value: unknown, maxLength = 500): string {
  let text: string;
  try {
    text = typeof value === "string" ? value : JSON.stringify(value) ?? String(value);
  } catch {
    text = String(value);
  }
  return text.length <= maxLength ? text : `${text.slice(0, maxLength)}…`;
}

export function formatTwitterApiProblem(error: unknown): string {
  if (!error || typeof error !== "object") {
    return boundedDiagnostic(error);
  }

  const problem = error as TwitterApiProblemLike & {
    message?: string;
    data?: TwitterApiProblemLike["data"] & {
      title?: string;
      detail?: string;
    };
  };
  const parts: string[] = [];
  if (problem.code !== undefined) parts.push(`code=${problem.code}`);
  if (problem.data?.title) parts.push(`title=${JSON.stringify(problem.data.title)}`);
  if (problem.data?.detail) parts.push(`detail=${JSON.stringify(problem.data.detail)}`);
  if (problem.data?.errors) {
    parts.push(`errors=${boundedDiagnostic(problem.data.errors)}`);
  }
  if (parts.length === 0 && problem.message) parts.push(problem.message);
  return boundedDiagnostic(parts.join(" ") || error);
}

async function ensureRepliedIdsLoaded(): Promise<void> {
  if (repliedIdsLoaded) return;
  repliedIdsLoaded = true;
  const log = await loadEngagementLog();
  for (const entry of log) {
    if (
      entry.type === "reply" ||
      entry.type === "escalated" ||
      entry.type === "skipped"
    ) {
      repliedIds.add(entry.targetTweetId);
    }
  }
  if (!lastSeenMentionId || !NUMERIC_TWEET_ID_PATTERN.test(lastSeenMentionId)) {
    lastSeenMentionId = resolveLastSeenMentionCursor(lastSeenMentionId, log);
  }
}

function sanitizeMentionText(mentionText: string): string {
  return mentionText
    .replace(/[\x00-\x1F\x7F]/g, " ")
    .replace(/[`{}<>]/g, "")
    .slice(0, 400)
    .trim();
}

function isSameOrOlderTweetId(candidate: string, cursor: string): boolean {
  if (
    !NUMERIC_TWEET_ID_PATTERN.test(candidate) ||
    !NUMERIC_TWEET_ID_PATTERN.test(cursor)
  ) {
    return candidate === cursor;
  }
  try {
    return BigInt(candidate) <= BigInt(cursor);
  } catch {
    return candidate === cursor;
  }
}

export function getMentionClaimLockPath(
  mentionId: string,
  claimRoot = MENTION_CLAIMS_DIR,
): string {
  const safeMentionId = mentionId.replace(/[^0-9A-Za-z_-]/g, "_");
  return resolve(claimRoot, `${safeMentionId}.lock`);
}

export async function tryClaimMentionForReply(
  mentionId: string,
  claimRoot = MENTION_CLAIMS_DIR,
): Promise<boolean> {
  await mkdir(claimRoot, { recursive: true });
  const claimPath = getMentionClaimLockPath(mentionId, claimRoot);
  try {
    const handle = await open(
      claimPath,
      constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY,
    );
    try {
      await handle.writeFile(
        JSON.stringify({ mentionId, claimedAt: new Date().toISOString() }),
      );
    } finally {
      await handle.close();
    }
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw err;
  }
}

export async function releaseMentionClaimForRetry(
  mentionId: string,
  claimRoot = MENTION_CLAIMS_DIR,
): Promise<void> {
  try {
    await unlink(getMentionClaimLockPath(mentionId, claimRoot));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
}

async function markMentionRetryable(mentionId: string): Promise<void> {
  repliedIds.delete(mentionId);
  try {
    await releaseMentionClaimForRetry(mentionId);
  } catch (err) {
    console.error(
      `[mention-monitor] Failed to release claim lock for ${mentionId}:`,
      (err as Error).message,
    );
  }
}

export interface MentionHyperContextOptions {
  linkAnalyses?: HyperLinkAnalysis[];
  threadTweets?: HyperThreadTweet[];
}

export async function buildMentionReplyContext(
  mention: Tweet,
  hyperContext: MentionHyperContextOptions = {},
): Promise<string> {
  const sanitizedMentionText = sanitizeMentionText(mention.text);
  let lane;
  try {
    const watchlist = await loadWatchlistConfig();
    lane = findWatchlistLaneForHandle(watchlist, mention.authorUsername);
  } catch {
    lane = undefined;
  }

  return buildEnhancedReplyContext(sanitizedMentionText, {
    mentionId: mention.id,
    authorId: mention.authorId,
    authorHandle: mention.authorUsername,
    createdAt: mention.createdAt,
    conversationId: mention.conversationId,
    referencedTweetIds: mention.referencedTweetIds,
    publicLane: lane?.label,
    publicLanePriority: lane?.priority,
    laneTopics: lane?.topics,
    alphaSignals: lane?.topics?.map(
      (topic) => `${topic} via @${mention.authorUsername}`,
    ),
    media: buildMentionMediaContext(mention),
    linkAnalyses: hyperContext.linkAnalyses,
    threadTweets: hyperContext.threadTweets,
  });
}

export function buildTrustedCuratorSignalContext(
  mention: Tweet,
): string | null {
  const signal = analyzeTrustedCuratorMention(mention, {
    trustedCuratorHandles: getTrustedCuratorHandles(),
    selfHandles: getSelfMentionHandles(),
    autoRepostEnabled: trustedCuratorAutoRepostEnabled(),
  });

  if (!signal.isTrustedCuratorSignal) return null;
  return formatTrustedCuratorSignal(signal);
}

async function handleTrustedCuratorSignal(mention: Tweet): Promise<boolean> {
  const signal = analyzeTrustedCuratorMention(mention, {
    trustedCuratorHandles: getTrustedCuratorHandles(),
    selfHandles: getSelfMentionHandles(),
    autoRepostEnabled: trustedCuratorAutoRepostEnabled(),
  });

  if (!signal.isTrustedCuratorSignal) return false;

  let context = formatTrustedCuratorSignal(signal);
  const targetTweetId = signal.targetTweetId ?? mention.id;

  if (signal.watchCandidateHandles.length > 0) {
    try {
      const promotion = await promoteHandlesToWatchlistFile(
        signal.watchCandidateHandles,
      );
      if (promotion.addedHandles.length > 0) {
        context = `${context}\n- watchlist promotion: added ${promotion.addedHandles.map((handle) => `@${handle}`).join(", ")} to ${promotion.laneId}`;
      } else {
        context = `${context}\n- watchlist promotion: no new handles; candidates already tracked`;
      }
    } catch (err) {
      context = `${context}\n- watchlist promotion blocked: ${(err as Error).message}`;
    }
  }

  if (
    signal.recommendedAction === "auto_repost_candidate" &&
    !isReadOnlyListenerMode()
  ) {
    try {
      await retweet(targetTweetId);
      await appendEngagementLog({
        tweetId: `retweet-${targetTweetId}`,
        type: "retweet",
        targetTweetId,
        timestamp: new Date().toISOString(),
        reason: "trusted_curator_auto_repost",
        context,
      });
      console.log(
        `[mention-monitor] Trusted curator @${signal.curatorHandle} triggered repost candidate ${targetTweetId}.`,
      );
      return true;
    } catch (err) {
      await appendEngagementLog({
        tweetId: `escalated-${mention.id}`,
        type: "escalated",
        targetTweetId: mention.id,
        timestamp: new Date().toISOString(),
        reason: `trusted_curator_repost_blocked:${(err as Error).message}`,
        context,
      });
      console.warn(
        `[mention-monitor] Trusted curator repost blocked for ${targetTweetId}: ${(err as Error).message}`,
      );
      return true;
    }
  }

  await appendEngagementLog({
    tweetId: `escalated-${mention.id}`,
    type: "escalated",
    targetTweetId: mention.id,
    timestamp: new Date().toISOString(),
    reason: "trusted_curator_queue_repost_or_quote_candidate",
    context,
  });
  console.log(
    `[mention-monitor] Queued trusted curator signal from @${signal.curatorHandle} for ${targetTweetId}.`,
  );
  return true;
}

// ─── Poll logic ───────────────────────────────────────────────────────────────

/**
 * Poll for new @mentions and auto-reply to each one.
 * Call this periodically (e.g., every 5 minutes via the scheduler).
 */
export async function pollMentions(): Promise<void> {
  if (pollInFlight) {
    console.log(
      "[mention-monitor] Previous poll still running; skipping overlapping tick.",
    );
    return;
  }
  pollInFlight = true;

  try {
    await pollMentionsOnce();
  } finally {
    pollInFlight = false;
  }
}

async function pollMentionsOnce(): Promise<void> {
  if (await killSwitch.isKilled()) {
    if (!killSwitchAllowsReadOnlyPolls()) {
      console.log(
        "[mention-monitor] Kill switch is active — skipping mention poll.",
      );
      return;
    }
    console.log(
      "[mention-monitor] Kill switch is active — read-only mention polling allowed; live replies remain blocked.",
    );
  }
  if (await circuitBreaker.isTripped()) {
    console.log(
      "[mention-monitor] Circuit breaker is tripped — skipping mention poll.",
    );
    return;
  }

  if (!canPollTwitterMentions(getSocialRuntimeDiagnostics(process.env))) {
    console.warn(
      "[mention-monitor] Skipping poll — Twitter mention prerequisites are not ready.",
    );
    return;
  }

  await ensureRepliedIdsLoaded();
  let mentions: Tweet[];
  try {
    mentions = await searchMentions(lastSeenMentionId);
  } catch (err) {
    if (lastSeenMentionId && isExpiredRecentSearchCursorError(err)) {
      const expiredCursor = lastSeenMentionId;
      console.warn(
        `[mention-monitor] Cursor ${expiredCursor} is outside X recent-search retention; retrying once without since_id.`,
      );
      try {
        mentions = await searchMentions();
        lastSeenMentionId = undefined;
      } catch (retryErr) {
        console.error(
          "[mention-monitor] Cursorless recovery poll failed:",
          formatTwitterApiProblem(retryErr),
        );
        throw retryErr;
      }
    } else {
      console.error(
        "[mention-monitor] Failed to fetch mentions:",
        formatTwitterApiProblem(err),
      );
      throw err;
    }
  }

  const activeCursor = lastSeenMentionId;
  const freshMentions = activeCursor
    ? mentions.filter(
        (mention) => !isSameOrOlderTweetId(mention.id, activeCursor),
      )
    : mentions;

  if (freshMentions.length === 0) {
    console.log("[mention-monitor] No new mentions beyond cursor.");
    coldStartSeeded = true;
    return;
  }

  if (
    !coldStartSeeded &&
    !lastSeenMentionId &&
    process.env.SOCIAL_REPLY_TO_EXISTING_BACKLOG !== "true"
  ) {
    lastSeenMentionId = freshMentions[0].id;
    coldStartSeeded = true;
    console.log(
      `[mention-monitor] Seeded cursor at latest mention ${lastSeenMentionId}; skipping ${freshMentions.length} existing mention(s).`,
    );
    return;
  }

  coldStartSeeded = true;
  console.log(
    `[mention-monitor] Found ${freshMentions.length} new mention(s).`,
  );

  for (const mention of freshMentions) {
    if (repliedIds.has(mention.id)) continue;
    const claimed = await tryClaimMentionForReply(mention.id);
    if (!claimed) {
      console.log(
        `[mention-monitor] Mention ${mention.id} is already claimed; skipping duplicate worker.`,
      );
      continue;
    }
    repliedIds.add(mention.id);

    const screenerDecision = screenMentionWithBasedNukem({
      mentionId: mention.id,
      text: mention.text,
      authorId: mention.authorId,
      authorHandle: mention.authorUsername,
    });
    const screenerContext = formatBasedNukemContext(screenerDecision);

    if (screenerDecision.action === "block_reply") {
      await appendEngagementLog({
        tweetId: `skipped-${mention.id}`,
        type: "skipped",
        targetTweetId: mention.id,
        timestamp: new Date().toISOString(),
        reason: `based_nukem_block:${screenerDecision.riskFlags.join(",") || screenerDecision.intent}`,
        context: screenerContext,
      });
      console.warn(
        `[mention-monitor] Based NUKEM blocked mention ${mention.id}: ${screenerDecision.reason}`,
      );
      continue;
    }

    if (screenerDecision.action === "escalate_admin") {
      await appendEngagementLog({
        tweetId: `escalated-${mention.id}`,
        type: "escalated",
        targetTweetId: mention.id,
        timestamp: new Date().toISOString(),
        reason: `based_nukem_escalate:${screenerDecision.riskFlags.join(",") || screenerDecision.intent}`,
        context: screenerContext,
      });
      console.warn(
        `[mention-monitor] Based NUKEM escalated mention ${mention.id}: ${screenerDecision.reason}`,
      );
      continue;
    }

    if (screenerDecision.action === "queue_for_review") {
      await appendEngagementLog({
        tweetId: `escalated-${mention.id}`,
        type: "escalated",
        targetTweetId: mention.id,
        timestamp: new Date().toISOString(),
        reason: `based_nukem_queue:${screenerDecision.tier}`,
        context: screenerContext,
      });
      console.log(
        `[mention-monitor] Based NUKEM queued mention ${mention.id}: ${screenerDecision.reason}`,
      );
      continue;
    }

    if (await handleTrustedCuratorSignal(mention)) {
      lastSeenMentionId = mention.id;
      continue;
    }

    if (shouldEscalateMention(mention.text)) {
      await appendEngagementLog({
        tweetId: `escalated-${mention.id}`,
        type: "escalated",
        targetTweetId: mention.id,
        timestamp: new Date().toISOString(),
        reason: "escalation_required",
        context: `${await buildMentionReplyContext(mention)}\n\n${screenerContext}`,
      });
      console.warn(
        `[mention-monitor] Escalated mention ${mention.id} for human review.`,
      );
      continue;
    }

    if (!shouldAutoReplyToMention(mention.text)) {
      await appendEngagementLog({
        tweetId: `skipped-${mention.id}`,
        type: "skipped",
        targetTweetId: mention.id,
        timestamp: new Date().toISOString(),
        reason: "auto_reply_disabled",
        context: screenerContext,
      });
      continue;
    }

    const linkAnalyses = await analyzeLinksFromText(mention.text);
    const threadTweets = await fetchThreadTweetsForMention(
      mention,
      fetchConversationTweets,
    );
    let replyContext = `${await buildMentionReplyContext(mention, { linkAnalyses, threadTweets })}\n\n${screenerContext}`;
    if (hasUnanalyzedMentionLinks(mention.text, linkAnalyses)) {
      const reviewReason = "link_analysis_required";
      await appendMentionToReviewQueue(
        buildReviewQueueItemFromMention(mention, {
          reason: reviewReason,
          context: replyContext,
          proposedReply: "Needs link analysis before DEVIO replies publicly.",
        }),
      );
      await appendEngagementLog({
        tweetId: `escalated-${mention.id}`,
        type: "escalated",
        targetTweetId: mention.id,
        timestamp: new Date().toISOString(),
        reason: reviewReason,
        context: replyContext,
      });
      console.log(
        `[mention-monitor] Queued mention ${mention.id}; link context needs analysis before reply.`,
      );
      continue;
    }

    const mediaContext = buildMentionMediaContext(mention);
    if (mediaNeedsVisualAnalysis(mediaContext)) {
      const reviewReason = "media_requires_visual_analysis";

      // ── Media Vibe Analysis (auto-reply path) ─────────────────────────────
      // Instead of punting every GIF/video to human review, analyze the media
      // into a grounded vibe read and let DEVIO reply with that context.
      // Gated by SOCIAL_MEDIA_VIBE_ANALYSIS (default on); if the analyzer
      // throws or returns an ungrounded read, fall back to the review queue.
      const vibeEnabled =
        process.env.SOCIAL_MEDIA_VIBE_ANALYSIS !== "false";
      if (vibeEnabled) {
        try {
          const enriched: ReplyMediaContext[] = [];
          for (const item of mediaContext) {
            const analysis = await analyzeMediaVibe({
              kind: item.kind as any,
              url: item.url,
              previewImageUrl: item.previewImageUrl,
              altText: item.altText,
            });
            enriched.push({
              ...item,
              visualDescription: analysis.visualDescription,
              vibeTag: analysis.vibeTag,
            });
            if (!analysis.altTextOnly && analysis.notes.length === 0) {
              console.log(
                `[mention-monitor] Media ${item.tweetId ?? mention.id} vibe → ${analysis.visualSummary} (tag=${analysis.vibeTag})`,
              );
            }
          }
          // Re-inject the grounded vibe read into the reply context so the
          // generator can react to the media. buildMentionReplyContext already
          // ran earlier, so we append a compact media-vibe block here.
          const vibeLines = enriched
            .map((e) => {
              const tag = e.vibeTag ? ` [${e.vibeTag}]` : "";
              const desc = e.visualDescription
                ? ` ${e.visualDescription}`
                : "";
              return `- attached media${tag}:${desc}`;
            })
            .join("\n");
          replyContext = `${replyContext}\n\nMEDIA VIBE (analyze before replying):\n${vibeLines}`;
        } catch (vibeErr) {
          console.error(
            `[mention-monitor] Media vibe analysis failed for ${mention.id}:`,
            (vibeErr as Error).message,
          );
          await appendMentionToReviewQueue(
            buildReviewQueueItemFromMention(mention, {
              reason: reviewReason,
              context: replyContext,
            }),
          );
          await appendEngagementLog({
            tweetId: `escalated-${mention.id}`,
            type: "escalated",
            targetTweetId: mention.id,
            timestamp: new Date().toISOString(),
            reason: reviewReason,
            context: replyContext,
          });
          console.log(
            `[mention-monitor] Queued mention ${mention.id}; media vibe analysis unavailable, sent to review.`,
          );
          continue;
        }
      } else {
        await appendMentionToReviewQueue(
          buildReviewQueueItemFromMention(mention, {
            reason: reviewReason,
            context: replyContext,
          }),
        );
        await appendEngagementLog({
          tweetId: `escalated-${mention.id}`,
          type: "escalated",
          targetTweetId: mention.id,
          timestamp: new Date().toISOString(),
          reason: reviewReason,
          context: replyContext,
        });
        console.log(
          `[mention-monitor] Queued mention ${mention.id}; attached media needs visual analysis before reply.`,
        );
        continue;
      }
    }

    const recentReplies = await getRecentReplyTexts(12);

    let replyText: string | null = null;
    try {
      replyText = await generateReply(mention.text, replyContext, {
        recentReplies,
      });
    } catch (err) {
      console.error(
        `[mention-monitor] Failed to generate reply for ${mention.id}:`,
        (err as Error).message,
      );
      await markMentionRetryable(mention.id);
      continue;
    }

    if (!replyText) {
      console.warn(
        `[mention-monitor] Content safety blocked reply to ${mention.id}`,
      );
      await appendEngagementLog({
        tweetId: `skipped-${mention.id}`,
        type: "skipped",
        targetTweetId: mention.id,
        timestamp: new Date().toISOString(),
        reason: "content_filter_block",
        context: replyContext,
      });
      continue;
    }

    let result;
    try {
      if (isReadOnlyListenerMode()) {
        await appendEngagementLog({
          tweetId: `escalated-${mention.id}`,
          type: "escalated",
          targetTweetId: mention.id,
          timestamp: new Date().toISOString(),
          reason: killSwitchAllowsReadOnlyPolls()
            ? "kill_switch_read_only_no_auto_reply"
            : "listener_only_no_auto_reply",
          replyText,
          context: replyContext,
        });
        console.log(
          `[mention-monitor] Listener-only mode queued mention ${mention.id}; no reply posted.`,
        );
        lastSeenMentionId = mention.id;
        continue;
      }

      result = await replyToTweet(mention.id, replyText);
    } catch (err) {
      console.error(
        `[mention-monitor] Failed to post reply to ${mention.id}:`,
        (err as Error).message,
      );
      await markMentionRetryable(mention.id);
      continue;
    }

    await appendEngagementLog({
      tweetId: result.id,
      type: "reply",
      targetTweetId: mention.id,
      replyText,
      timestamp: new Date().toISOString(),
      context: replyContext,
    });

    lastSeenMentionId = mention.id;
    console.log(`[mention-monitor] Replied to ${mention.id}: "${replyText}"`);
  }

  // Advance cursor to the most recent mention
  if (mentions.length > 0) {
    lastSeenMentionId = mentions[0].id;
  }
}

/**
 * Start continuous mention monitoring with a given poll interval.
 * @param intervalMs - Polling interval in milliseconds (default: 5 minutes)
 */
const MAX_MENTION_FETCH_BACKOFF_MS = 60 * 60 * 1000;

export function computeMentionFetchBackoffMs(
  consecutiveFailures: number,
  intervalMs: number,
): number {
  const exponent = Math.max(0, Math.min(consecutiveFailures - 1, 10));
  return Math.min(intervalMs * 2 ** exponent, MAX_MENTION_FETCH_BACKOFF_MS);
}

export function startMentionMonitor(
  intervalMs = 5 * 60 * 1000,
): NodeJS.Timeout {
  console.log(
    `[mention-monitor] Starting — polling every ${Math.round(intervalMs / 1000)}s`,
  );

  // A recursive timeout lets failures back off without overlapping polls.
  let consecutiveFailures = 0;
  let timer: NodeJS.Timeout;
  const schedule = (delayMs: number): void => {
    timer = setTimeout(async () => {
      try {
        await pollMentions();
        consecutiveFailures = 0;
      } catch (error) {
        consecutiveFailures += 1;
        console.error(
          "[mention-monitor] Unhandled poll failure:",
          formatTwitterApiProblem(error),
        );
      } finally {
        const delay = consecutiveFailures
          ? computeMentionFetchBackoffMs(consecutiveFailures, intervalMs)
          : intervalMs;
        schedule(delay);
      }
    }, delayMs);
    if (process.env.SOCIAL_TIMER_UNREF === "true" && timer.unref) timer.unref();
  };

  schedule(0);
  return timer!;
}
