import type { ScheduleContext } from "./social-strategy.js";
import type { Tweet, TweetMediaAttachment } from "./twitter-client.js";
import {
  findWatchlistLaneForHandle,
  normalizeWatchlistHandle,
  type WatchlistConfig,
  type WatchlistLaneMatch,
} from "./watchlist.js";

export type GlobalAlphaCandidateAction = "repost" | "quote" | "review" | "skip";

export interface GlobalAlphaCandidateMetrics {
  likes?: number;
  reposts?: number;
  replies?: number;
  impressions?: number;
}

export interface GlobalAlphaCandidate {
  tweet: Tweet;
  metrics?: GlobalAlphaCandidateMetrics;
}

export interface GlobalAlphaScannerOptions {
  watchlist: WatchlistConfig;
  maxItems?: number;
}

export interface GlobalAlphaCandidateRecommendation {
  tweet: Tweet;
  score: number;
  action: GlobalAlphaCandidateAction;
  reason: string;
  context: string;
  lane?: WatchlistLaneMatch;
}

const ALPHA_TERMS = [
  "base",
  "coinbase",
  "base app",
  "x402",
  "agent",
  "agents",
  "onchain",
  "builder",
  "builders",
  "payment",
  "payments",
  "checkout",
  "treasury",
  "reconciliation",
  "compliance",
];

const QUOTE_TERMS = [
  "x402",
  "agent",
  "agents",
  "payments",
  "checkout",
  "treasury",
  "reconciliation",
  "compliance",
  "coinbase",
  "base app",
];

function includesTerm(text: string, term: string): boolean {
  return text.toLowerCase().includes(term.toLowerCase());
}

function sanitizeTweetText(text: string): string {
  return text
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "") // strip control characters
    .replace(/[\r\n\t]+/g, " ") // collapse newlines/tabs to a single space
    .replace(/ {2,}/g, " ") // collapse runs of spaces
    .trim();
}

function engagementScore(metrics: GlobalAlphaCandidateMetrics | undefined): number {
  return (
    (metrics?.likes ?? 0) +
    (metrics?.reposts ?? 0) * 3 +
    (metrics?.replies ?? 0) * 2 +
    Math.min(metrics?.impressions ?? 0, 10000) / 1000
  );
}

function laneScore(lane: WatchlistLaneMatch | undefined): number {
  if (!lane) return 0;
  if (lane.id === "nuked") return -1000;
  if (lane.priority === "critical") return 100;
  if (lane.priority === "high") return 80;
  if (lane.priority === "medium") return 55;
  return 30;
}

function textAlphaScore(text: string): number {
  return ALPHA_TERMS.reduce(
    (score, term) => score + (includesTerm(text, term) ? 8 : 0),
    0,
  );
}

function mediaRequiresReview(media: TweetMediaAttachment[] | undefined): boolean {
  return (media ?? []).some(
    (item) => item.type === "video" || item.type === "animated_gif" || item.type === "unknown",
  );
}

function findPolicyAvoidTerm(text: string, watchlist: WatchlistConfig): string | undefined {
  return watchlist.engagementPolicy.avoid.find((term) => includesTerm(text, term));
}

function buildCandidateContext(
  candidate: GlobalAlphaCandidate,
  lane: WatchlistLaneMatch | undefined,
  action: GlobalAlphaCandidateAction,
  reason: string,
  score: number,
): string {
  const handle = candidate.tweet.authorUsername
    ? `@${normalizeWatchlistHandle(candidate.tweet.authorUsername)}`
    : "@unknown";
  return [
    `candidate: ${handle} / ${candidate.tweet.id}`,
    `watchlist lane: ${lane ? `${lane.label} (${lane.id}, ${lane.priority})` : "none"}`,
    `score: ${Math.round(score)}`,
    `recommended action: ${action}`,
    `reason: ${reason}`,
    action === "quote"
      ? "D0xedDev take: synthesize why this matters for Base builders before any public quote."
      : "safety: read-only recommendation; public write still requires caller gate/approval.",
  ].join("\n");
}

export function recommendGlobalAlphaCandidateAction(
  candidate: GlobalAlphaCandidate,
  options: GlobalAlphaScannerOptions,
): GlobalAlphaCandidateRecommendation {
  const text = candidate.tweet.text ?? "";
  const lane = findWatchlistLaneForHandle(options.watchlist, candidate.tweet.authorUsername);
  const policyAvoidTerm = findPolicyAvoidTerm(text, options.watchlist);
  let score = laneScore(lane) + textAlphaScore(text) + engagementScore(candidate.metrics);
  let action: GlobalAlphaCandidateAction = "skip";
  let reason = "author_not_on_watchlist";

  if (lane?.id === "nuked") {
    action = "skip";
    reason = "blocked_watchlist_lane";
    score = -1000;
  } else if (policyAvoidTerm) {
    action = "skip";
    reason = "policy_avoid_term";
    score = -900;
  } else if (lane && mediaRequiresReview(candidate.tweet.media)) {
    action = "review";
    reason = "media_requires_human_review";
    score += 20;
  } else if (lane) {
    const quoteWorthy = QUOTE_TERMS.some((term) => includesTerm(text, term));
    action = quoteWorthy ? "quote" : "repost";
    reason = quoteWorthy ? "explainable_base_alpha" : "trusted_watchlist_signal";
  } else {
    // author_not_on_watchlist — always skipped; zero score so high-engagement
    // non-watchlist posts never crowd out actionable watchlist candidates.
    score = 0;
  }

  return {
    tweet: candidate.tweet,
    score,
    action,
    reason,
    lane,
    context: buildCandidateContext(candidate, lane, action, reason, score),
  };
}

export function rankGlobalAlphaCandidates(
  candidates: GlobalAlphaCandidate[],
  options: GlobalAlphaScannerOptions,
): GlobalAlphaCandidateRecommendation[] {
  return candidates
    .map((candidate) => recommendGlobalAlphaCandidateAction(candidate, options))
    .sort((a, b) => b.score - a.score || a.tweet.id.localeCompare(b.tweet.id));
}

export function buildGlobalAlphaScannerContext(
  candidates: GlobalAlphaCandidate[],
  options: GlobalAlphaScannerOptions,
): string {
  const ranked = rankGlobalAlphaCandidates(candidates, options).slice(0, options.maxItems ?? 5);
  const lines = ranked.map((item, index) => {
    const handle = item.tweet.authorUsername
      ? `@${normalizeWatchlistHandle(item.tweet.authorUsername)}`
      : "@unknown";
    return [
      `${index + 1}. ${handle}: ${sanitizeTweetText(item.tweet.text ?? "")}`,
      `   lane: ${item.lane ? `${item.lane.label} (${item.lane.id})` : "none"}`,
      `   score: ${Math.round(item.score)}`,
      `   recommended action: ${item.action}`,
      `   reason: ${item.reason}`,
    ].join("\n");
  });

  return [
    "GLOBAL ALPHA WATCH SCANNER",
    "mode: read-only candidate scoring; no public write is performed here.",
    "slot: global_alpha_watch",
    "safety: caller must separately gate reposts/quotes/replies and avoid financial advice, token shills, secret disclosure, and private ops.",
    "",
    ...lines,
  ].join("\n").trim();
}

export function buildGlobalAlphaWatchPromptContext(
  scheduleContext: Pick<ScheduleContext, "slotKey">,
  candidates: GlobalAlphaCandidate[],
  options: GlobalAlphaScannerOptions,
): string {
  if (scheduleContext.slotKey !== "global_alpha_watch") {
    return "";
  }

  return buildGlobalAlphaScannerContext(candidates, options);
}
