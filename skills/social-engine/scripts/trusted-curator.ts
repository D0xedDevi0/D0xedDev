import type { Tweet } from "./twitter-client.js";
import { normalizeWatchlistHandle } from "./watchlist.js";

export const DEFAULT_TRUSTED_CURATOR_HANDLES = ["d0xb00m", "smcintoshi"];
export const DEFAULT_SELF_HANDLES = ["d0xeddevi0", "d0xeddev"];

export type TrustedCuratorTargetSource =
  | "referenced_tweet"
  | "conversation"
  | "mention";

export type TrustedCuratorAction =
  | "ignore"
  | "queue_repost_candidate"
  | "auto_repost_candidate";

export interface TrustedCuratorMentionOptions {
  trustedCuratorHandles?: string[];
  selfHandles?: string[];
  autoRepostEnabled?: boolean;
}

export interface TrustedCuratorSignal {
  isTrustedCuratorSignal: boolean;
  curatorHandle?: string;
  mentionedHandles: string[];
  watchCandidateHandles: string[];
  targetTweetId?: string;
  targetTweetIdSource?: TrustedCuratorTargetSource;
  recommendedAction: TrustedCuratorAction;
  reason: string;
}

export function parseHandleList(
  raw: string | undefined,
  fallback: string[] = [],
): string[] {
  const values = raw
    ? raw
        .split(/[\s,]+/)
        .map((handle) => normalizeWatchlistHandle(handle))
        .filter(Boolean)
    : fallback.map((handle) => normalizeWatchlistHandle(handle)).filter(Boolean);

  return Array.from(new Set(values));
}

export function extractMentionedHandles(text: string): string[] {
  const handles = new Set<string>();
  const pattern = /@([A-Za-z0-9_]{1,15})/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    handles.add(normalizeWatchlistHandle(match[1]));
  }

  return Array.from(handles);
}

function deriveTrustedCuratorTarget(
  mention: Tweet,
): { targetTweetId: string; source: TrustedCuratorTargetSource } {
  const referenced = mention.referencedTweetIds?.find(
    (tweetId) => tweetId && tweetId !== mention.id,
  );
  if (referenced) {
    return { targetTweetId: referenced, source: "referenced_tweet" };
  }

  if (mention.conversationId && mention.conversationId !== mention.id) {
    return { targetTweetId: mention.conversationId, source: "conversation" };
  }

  return { targetTweetId: mention.id, source: "mention" };
}

export function analyzeTrustedCuratorMention(
  mention: Tweet,
  options: TrustedCuratorMentionOptions = {},
): TrustedCuratorSignal {
  const curatorHandle = normalizeWatchlistHandle(mention.authorUsername ?? "");
  const trustedCurators = new Set(
    (options.trustedCuratorHandles ?? DEFAULT_TRUSTED_CURATOR_HANDLES).map(
      (handle) => normalizeWatchlistHandle(handle),
    ),
  );
  const selfHandles = new Set(
    [
      ...DEFAULT_SELF_HANDLES,
      ...(options.selfHandles ?? []),
    ].map((handle) => normalizeWatchlistHandle(handle)),
  );
  const mentionedHandles = extractMentionedHandles(mention.text);

  if (!curatorHandle || !trustedCurators.has(curatorHandle)) {
    return {
      isTrustedCuratorSignal: false,
      mentionedHandles,
      watchCandidateHandles: [],
      recommendedAction: "ignore",
      reason: "author_not_trusted_curator",
    };
  }

  const mentionsSelf = mentionedHandles.some((handle) => selfHandles.has(handle));
  if (!mentionsSelf) {
    return {
      isTrustedCuratorSignal: false,
      curatorHandle,
      mentionedHandles,
      watchCandidateHandles: [],
      recommendedAction: "ignore",
      reason: "trusted_curator_without_self_tag",
    };
  }

  const watchCandidateHandles = mentionedHandles.filter(
    (handle) => !selfHandles.has(handle) && !trustedCurators.has(handle),
  );
  const target = deriveTrustedCuratorTarget(mention);
  const canAutoRepost =
    options.autoRepostEnabled === true &&
    target.source !== "mention" &&
    target.targetTweetId !== mention.id;

  return {
    isTrustedCuratorSignal: true,
    curatorHandle,
    mentionedHandles,
    watchCandidateHandles,
    targetTweetId: target.targetTweetId,
    targetTweetIdSource: target.source,
    recommendedAction: canAutoRepost
      ? "auto_repost_candidate"
      : "queue_repost_candidate",
    reason: canAutoRepost
      ? "trusted_curator_tag_auto_repost_enabled"
      : "trusted_curator_tag_queue_for_safe_repost_or_quote",
  };
}

export function formatTrustedCuratorSignal(
  signal: TrustedCuratorSignal,
): string {
  const watchCandidates = signal.watchCandidateHandles.length
    ? signal.watchCandidateHandles.map((handle) => `@${handle}`).join(", ")
    : "none";
  const mentioned = signal.mentionedHandles.length
    ? signal.mentionedHandles.map((handle) => `@${handle}`).join(", ")
    : "none";

  return [
    "TRUSTED CURATOR SIGNAL:",
    `- curator: ${signal.curatorHandle ? `@${signal.curatorHandle}` : "unknown"}`,
    `- mentioned handles: ${mentioned}`,
    `- based-chad watch candidates: ${watchCandidates}`,
    `- target tweet: ${signal.targetTweetId ?? "unknown"}`,
    `- target source: ${signal.targetTweetIdSource ?? "unknown"}`,
    `- recommended action: ${signal.recommendedAction}`,
    `- reason: ${signal.reason}`,
    "- safety: obey X reply/quote restrictions; never expose private ops; prefer like/repost or draft a quote/comment when API policy blocks direct comments.",
  ].join("\n");
}
