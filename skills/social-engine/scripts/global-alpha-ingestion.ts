import type {
  ReplyQueueFile,
  ReplyQueueItem,
  ReplyQueueMediaItem,
} from "../../../app/api/admin/social/queue-model.js";
import {
  rankGlobalAlphaCandidates,
  type GlobalAlphaCandidate,
  type GlobalAlphaCandidateRecommendation,
} from "./global-alpha-scanner.js";
import {
  flattenWatchlistHandles,
  normalizeWatchlistHandle,
  type WatchlistConfig,
} from "./watchlist.js";

export interface GlobalAlphaCandidateFetchInput {
  maxTweetsPerHandle: number;
}

export type GlobalAlphaCandidateFetcher = (
  handle: string,
  input: GlobalAlphaCandidateFetchInput,
) => Promise<GlobalAlphaCandidate[]>;

export interface GlobalAlphaScoutOptions {
  maxTweetsPerHandle?: number;
}

export interface BuildGlobalAlphaReviewQueueOptions {
  watchlist: WatchlistConfig;
  now?: string;
  maxItems?: number;
}

function sanitizeQueueText(text: string | undefined): string {
  return (text ?? "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/ {2,}/g, " ")
    .trim();
}

function buildProposedReviewText(
  recommendation: GlobalAlphaCandidateRecommendation,
): string {
  if (recommendation.action === "quote") {
    return "Draft a D0xedDev quote with builder-first Base context. Human approval required before any public post.";
  }
  if (recommendation.action === "repost") {
    return "Review trusted signal before reposting. Human approval required before any public amplification.";
  }
  return "Review global alpha candidate with human context/visual grounding before any public action.";
}

function buildMediaItems(
  recommendation: GlobalAlphaCandidateRecommendation,
): ReplyQueueMediaItem[] | undefined {
  const media = recommendation.tweet.media ?? [];
  if (media.length === 0) return undefined;
  return media.map((item) => ({
    kind: item.type,
    source: "global-alpha-watch",
    tweetId: recommendation.tweet.id,
    ...(item.altText ? { altText: item.altText } : {}),
    ...(item.previewImageUrl ? { previewImageUrl: item.previewImageUrl } : {}),
    ...(item.url ? { url: item.url } : {}),
    ...(item.durationMs !== undefined ? { durationMs: item.durationMs } : {}),
  }));
}

function buildReviewQueueItem(
  recommendation: GlobalAlphaCandidateRecommendation,
  now: string,
): ReplyQueueItem {
  const action = recommendation.action;
  const handle = recommendation.tweet.authorUsername
    ? normalizeWatchlistHandle(recommendation.tweet.authorUsername)
    : "unknown";
  const reason =
    recommendation.action === "review"
      ? "media_requires_visual_analysis"
      : sanitizeQueueText(recommendation.reason).slice(0, 120) || "global_alpha_review";
  const text = sanitizeQueueText(recommendation.tweet.text);

  return {
    id: `global-alpha-${recommendation.tweet.id}-${action}`,
    mentionId: recommendation.tweet.id,
    mentionAuthor: handle,
    mentionText: text,
    proposedReply: buildProposedReviewText(recommendation),
    riskFlags: ["global_alpha_watch", `recommended_${action}`, reason],
    styleTag: `global-alpha-${action}`,
    confidence: Math.max(0, Math.min(1, recommendation.score / 150)),
    status: "pending",
    createdAt: now,
    updatedAt: now,
    source: "global-alpha-ingestion",
    reviewReason: reason,
    context: [
      recommendation.context,
      "",
      "queue mode: read-only recommendation pending human review only; no public X write is performed by ingestion.",
    ]
      .join("\n")
      .slice(0, 4000),
    media: buildMediaItems(recommendation),
    thread: {
      ...(recommendation.tweet.conversationId
        ? { conversationId: recommendation.tweet.conversationId }
        : {}),
      ...(recommendation.tweet.referencedTweetIds?.length
        ? { referencedTweetIds: recommendation.tweet.referencedTweetIds }
        : {}),
    },
  };
}

export async function scoutGlobalAlphaCandidates(
  watchlist: WatchlistConfig,
  fetcher: GlobalAlphaCandidateFetcher,
  options: GlobalAlphaScoutOptions = {},
): Promise<GlobalAlphaCandidate[]> {
  const maxTweetsPerHandle = options.maxTweetsPerHandle ?? 5;
  const handles = flattenWatchlistHandles(watchlist);
  const batches: GlobalAlphaCandidate[][] = [];

  for (const handle of handles) {
    const candidates = await fetcher(handle, { maxTweetsPerHandle });
    batches.push(candidates);
  }

  return batches.flat();
}

export function buildGlobalAlphaReviewQueueItems(
  candidates: GlobalAlphaCandidate[],
  options: BuildGlobalAlphaReviewQueueOptions,
): ReplyQueueItem[] {
  const now = options.now ?? new Date().toISOString();
  return rankGlobalAlphaCandidates(candidates, {
    watchlist: options.watchlist,
    maxItems: options.maxItems,
  })
    .filter((recommendation) => recommendation.action !== "skip")
    .slice(0, options.maxItems ?? 5)
    .map((recommendation) => buildReviewQueueItem(recommendation, now));
}

export function upsertGlobalAlphaReviewQueueItems(
  queue: ReplyQueueFile,
  items: ReplyQueueItem[],
): ReplyQueueFile {
  const existingIds = new Set(queue.items.map((item) => item.id));
  const incomingById = new Map(items.map((item) => [item.id, item] as const));
  const newItems = items.filter((item) => !existingIds.has(item.id));
  const updatedExistingItems = queue.items.map((item) => {
    const incoming = incomingById.get(item.id);
    if (!incoming || item.status !== "pending") return item;
    return { ...incoming, createdAt: item.createdAt, status: item.status };
  });
  return {
    ...queue,
    items: [...newItems, ...updatedExistingItems],
  };
}
