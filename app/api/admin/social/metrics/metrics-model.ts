/**
 * Admin Social Metrics — local model helpers.
 *
 * This file intentionally keeps Next `app/**` code independent from ignored
 * deploy paths such as `skills/`. Vercel does not upload ignored paths, so app
 * routes must not import skill scripts at build time.
 */

import { existsSync, readFileSync } from "fs";
import { resolve } from "path";

export type JsonRecord = Record<string, unknown>;
export type ContentStyle = "shitpost" | "alpha" | "scam-alert" | "community";

export interface PerformanceMetrics {
  impressions: number;
  likes: number;
  shares: number;
  replies: number;
}

export interface PerformanceMemoryEntry {
  id: string;
  topic: string;
  style: ContentStyle;
  createdAt: string;
  source?: string;
  text?: string;
  metrics?: Partial<PerformanceMetrics>;
}

export interface PerformanceMemory {
  updatedAt: string;
  lastRefreshAt?: string | null;
  lastLiveSyncAt?: string | null;
  lastRefreshStatus?: "live" | "fallback";
  entries: PerformanceMemoryEntry[];
}

export interface StyleSummary {
  style: ContentStyle;
  averageScore: number;
  totalScore: number;
  sampleSize: number;
}

export interface TopicSummary {
  topic: string;
  averageScore: number;
  totalScore: number;
  sampleSize: number;
}

export interface TopicFatigue {
  topic: string;
  count: number;
  action: "avoid" | "reduce";
}

export interface MLAvailability {
  available: boolean;
  status: "trained" | "untrained" | "unknown";
  modelVersion: string;
  accuracy: number;
  trainedAt: string | null;
}

export interface LearningInsights {
  updatedAt: string;
  topStyles: StyleSummary[];
  winningTopics: TopicSummary[];
  topicFatigue: TopicFatigue[];
  mlAvailability: MLAvailability;
  recommendations: {
    leanStyles: ContentStyle[];
    leanTopics: string[];
    avoidTopics: string[];
    reduceTopics: string[];
  };
  promptContext: string;
}

export interface LearningReport {
  updatedAt: string;
  status: "live" | "fallback";
  sampleSize: number;
  promptContext: string;
  weeklyRecommendations: string[];
  adminOnly: {
    topLessons: string[];
    modelStatus: string;
    needsLiveMetrics: boolean;
  };
}

export interface VisualPlanSummary {
  shouldGenerate: boolean;
  mode: string;
  reason?: string;
  prompt?: string;
  aspectRatio?: string;
  platform?: string;
  postedAt?: string;
  tweetId?: unknown;
  text?: unknown;
}

export interface AutonomyDecisionReceiptSummary {
  status?: string;
  planStatus?: string;
  autonomyTier?: string;
  sleepWakeState?: string;
  dailyGoalCount: number;
  weeklyGoalCount: number;
  recommendedActionCount: number;
}

export interface AutonomyDecisionReceiptPreview {
  kind: "autonomy_decision_receipt";
  generatedAt: string;
  source: string;
  summary: AutonomyDecisionReceiptSummary;
  review: {
    status: string;
    operator?: string;
    note?: string;
  };
  sideEffects: {
    livePostExecuted: boolean;
    tradeExecuted: boolean;
    providerCallExecuted: boolean;
  };
  safetyGates: string[];
  recommendedActions: string[];
  constraints: string[];
}

export interface SocialLiveWindowReceiptPreview {
  kind: "social_live_window_receipt";
  event: "started" | "bounded_runtime_reached" | "stopped" | "unknown";
  generatedAt: string;
  source: string;
  mode: "dry-run" | "live" | "listener-only" | "unknown";
  window: {
    startedAt: string | null;
    maxRuntimeMinutes: number | null;
    selfStopConfigured: boolean;
  };
  sideEffects: {
    livePostingEnabled: boolean;
    safeOnlyReplies: boolean;
    backlogRepliesEnabled: boolean;
    visualEngineEnabled: boolean;
  };
}

export interface SocialLiveWindowCard {
  state: "idle" | "active" | "self-stopped" | "missing-self-stop";
  statusLabel: string;
  tone: "muted" | "live" | "safe" | "warning";
  mode: SocialLiveWindowReceiptPreview["mode"];
  startedAt: string | null;
  endsAt: string | null;
  elapsedMinutes: number | null;
  remainingMinutes: number | null;
  progressPercent: number;
  livePosts24h: number;
  blocked24h: number;
  selfStopConfigured: boolean;
  safeOnlyReplies: boolean;
  backlogRepliesEnabled: boolean;
  visualEngineEnabled: boolean;
}

export interface SyncedPostPreview {
  tweetId?: unknown;
  text?: unknown;
  style?: unknown;
  platform?: unknown;
  postedAt?: unknown;
  metricsSyncedAt?: unknown;
  engagementScore: number;
  metrics: Partial<PerformanceMetrics>;
  abTest?: {
    testId?: unknown;
    variantId?: unknown;
    variant?: unknown;
    resultRecorded: boolean;
    resultRecordedAt?: unknown;
  };
}

export interface AdminSocialObservability {
  metricsSync: {
    lastSyncedAt: string | null;
    syncedLivePosts: number;
    pendingLivePosts: number;
    dryRunSyncedPosts: number;
    learningStatus: "live" | "fallback" | "unknown";
    learningSampleSize: number;
  };
  feedbackLoop: {
    status: "learning-live" | "collecting-metrics" | "needs-live-metrics";
    actionLabel: string;
    promptContext: string;
    leanStyles: ContentStyle[];
    leanTopics: string[];
    reduceTopics: string[];
    avoidTopics: string[];
    weeklyRecommendations: string[];
  };
  abTesting: {
    total: number;
    recorded: number;
    pending: number;
    latestRecordedAt: string | null;
    byVariant: Record<string, number>;
    pendingTestIds: string[];
  };
  latestSyncedPosts: SyncedPostPreview[];
}

export interface AdminSocialMetricsSource {
  posts: JsonRecord[];
  engagementLog: JsonRecord[];
  performanceMemory: JsonRecord;
  watchlist: JsonRecord;
  killSwitch: JsonRecord;
  circuitBreaker: JsonRecord;
  autonomyDecisionReceiptsPath?: string;
  liveWindowReceiptsPath?: string;
  env?: Record<string, string | undefined>;
  now?: Date;
}

const DEFAULT_SCORE_WEIGHTS = {
  impressions: 0.05,
  likes: 1,
  shares: 3,
  replies: 4,
} as const;

const ML_METRICS_PATH = resolve(process.cwd(), "ml/models/metrics.json");
const DEFAULT_AUTONOMY_DECISION_RECEIPTS_PATH = resolve(
  process.cwd(),
  "skills/social-engine/data/autonomy-decision-receipts.json",
);
const DEFAULT_LIVE_WINDOW_RECEIPTS_PATH = resolve(
  process.cwd(),
  "skills/social-engine/data/live-window-receipts.json",
);

function roundScore(value: number): number {
  return Math.round(value * 100) / 100;
}

function sanitizeAutonomyReceiptText(
  value: unknown,
  fallback = "review detail",
): string {
  const raw = typeof value === "string" ? value : fallback;
  const scrubbed = raw
    .replace(
      /\b[A-Z0-9_]*(?:API[_\s-]?KEY|ACCESS[_\s-]?TOKEN|REFRESH[_\s-]?TOKEN|SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE[_\s-]?KEY)[A-Z0-9_]*\b\s*(?:[:=]|is|of)?\s*[^,.;\n]*/gi,
      "credential detail",
    )
    .replace(/private\s+(?:key|wallet|seed phrase)[^,.;\n]*/gi, "credential detail")
    .replace(/seed\s+phrase[^,.;\n]*/gi, "credential detail")
    .replace(
      /\b(?:api\s*key|access\s*token|refresh\s*token|bearer\s+token|secret(?:[-_\s]?token)?|token|password|passwd|private\s*key)\b\s*(?:[:=]|is|of)?\s*[^,.;\n]*/gi,
      "credential detail",
    )
    .replace(/\bBearer\s+[A-Za-z0-9._-]{8,}/gi, "credential detail")
    .replace(/\b(?:sk|pk|rk|ghp|github_pat)[-_][A-Za-z0-9_.\-]{8,}/gi, "credential detail")
    .replace(/APPROVE EXECUTION/gi, "approval gate")
    .replace(/\bmust-not-leak\b/gi, "redacted detail")
    .trim();
  return (scrubbed || fallback).slice(0, 220);
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value
        .map((item) => sanitizeAutonomyReceiptText(item, "review detail"))
        .filter(Boolean)
    : [];
}

function normalizeTopic(topic: string): string {
  return topic.trim().toLowerCase().replace(/\s+/g, " ");
}

function sortEntriesNewestFirst(
  entries: PerformanceMemoryEntry[],
): PerformanceMemoryEntry[] {
  return [...entries].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

function scorePerformanceMetrics(
  metrics: Partial<PerformanceMetrics>,
  weights = DEFAULT_SCORE_WEIGHTS,
): number {
  return roundScore(
    (metrics.impressions ?? 0) * weights.impressions +
      (metrics.likes ?? 0) * weights.likes +
      (metrics.shares ?? 0) * weights.shares +
      (metrics.replies ?? 0) * weights.replies,
  );
}

function scorePerformanceEntry(entry: PerformanceMemoryEntry): number {
  return scorePerformanceMetrics(entry.metrics ?? {});
}

function summarizeTopStyles(
  entries: PerformanceMemoryEntry[],
  limit = 3,
): StyleSummary[] {
  const grouped = new Map<
    ContentStyle,
    { totalScore: number; sampleSize: number }
  >();

  for (const entry of entries) {
    const current = grouped.get(entry.style) ?? {
      totalScore: 0,
      sampleSize: 0,
    };
    current.totalScore += scorePerformanceEntry(entry);
    current.sampleSize += 1;
    grouped.set(entry.style, current);
  }

  return Array.from(grouped.entries())
    .map(([style, summary]) => ({
      style,
      totalScore: roundScore(summary.totalScore),
      averageScore: roundScore(summary.totalScore / summary.sampleSize),
      sampleSize: summary.sampleSize,
    }))
    .sort(
      (a, b) =>
        b.averageScore - a.averageScore ||
        b.totalScore - a.totalScore ||
        b.sampleSize - a.sampleSize,
    )
    .slice(0, limit);
}

function summarizeWinningTopics(
  entries: PerformanceMemoryEntry[],
  limit = 3,
): TopicSummary[] {
  const grouped = new Map<
    string,
    { topic: string; totalScore: number; sampleSize: number; lastSeenAt: number }
  >();

  for (const entry of entries) {
    const key = normalizeTopic(entry.topic);
    const current = grouped.get(key) ?? {
      topic: entry.topic,
      totalScore: 0,
      sampleSize: 0,
      lastSeenAt: 0,
    };

    const entryTime = new Date(entry.createdAt).getTime();
    current.totalScore += scorePerformanceEntry(entry);
    current.sampleSize += 1;
    current.lastSeenAt = Math.max(current.lastSeenAt, entryTime);
    if (entryTime >= current.lastSeenAt) {
      current.topic = entry.topic;
    }
    grouped.set(key, current);
  }

  return Array.from(grouped.values())
    .map((summary) => ({
      topic: summary.topic,
      totalScore: roundScore(summary.totalScore),
      averageScore: roundScore(summary.totalScore / summary.sampleSize),
      sampleSize: summary.sampleSize,
    }))
    .sort(
      (a, b) =>
        b.averageScore - a.averageScore ||
        b.totalScore - a.totalScore ||
        b.sampleSize - a.sampleSize,
    )
    .slice(0, limit);
}

function detectTopicFatigue(
  entries: PerformanceMemoryEntry[],
  recentLimit = 6,
): TopicFatigue[] {
  const recent = sortEntriesNewestFirst(entries).slice(0, recentLimit);
  const counts = new Map<string, { topic: string; count: number }>();

  for (const entry of recent) {
    const key = normalizeTopic(entry.topic);
    const current = counts.get(key) ?? { topic: entry.topic, count: 0 };
    current.count += 1;
    counts.set(key, current);
  }

  return Array.from(counts.values())
    .filter((item) => item.count >= 2)
    .map(
      (item): TopicFatigue => ({
        topic: item.topic,
        count: item.count,
        action: item.count >= 3 ? "avoid" : "reduce",
      }),
    )
    .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic));
}

function checkMLAvailability(): MLAvailability {
  if (!existsSync(ML_METRICS_PATH)) {
    return {
      available: false,
      status: "unknown",
      modelVersion: "n/a",
      accuracy: 0,
      trainedAt: null,
    };
  }

  try {
    const raw = readFileSync(ML_METRICS_PATH, "utf-8");
    const metrics = JSON.parse(raw) as {
      accuracy?: number;
      trainedAt?: string;
      modelVersion?: string;
    };

    const trainedAt = metrics.trainedAt ?? null;
    return {
      available: trainedAt !== null,
      status: trainedAt ? "trained" : "untrained",
      modelVersion: metrics.modelVersion ?? "v1",
      accuracy: roundScore(metrics.accuracy ?? 0),
      trainedAt,
    };
  } catch {
    return {
      available: false,
      status: "unknown",
      modelVersion: "n/a",
      accuracy: 0,
      trainedAt: null,
    };
  }
}

function buildLearningPromptContext(insights: LearningInsights): string {
  const topStyles = insights.topStyles.length
    ? insights.topStyles
        .map((entry) => `${entry.style} (avg ${entry.averageScore})`)
        .join(", ")
    : "none yet";
  const winningTopics = insights.winningTopics.length
    ? insights.winningTopics.map((entry) => entry.topic).join(", ")
    : "none yet";
  const fatigue = insights.topicFatigue.length
    ? insights.topicFatigue
        .map((entry) => `${entry.action} ${entry.topic}`)
        .join("; ")
    : "none";
  const mlStatus = insights.mlAvailability.available
    ? `${insights.mlAvailability.status} (${insights.mlAvailability.modelVersion}, acc ${insights.mlAvailability.accuracy})`
    : insights.mlAvailability.status;

  return [
    `Recent winning styles: ${topStyles}.`,
    `Recent winning topics: ${winningTopics}.`,
    `Topic fatigue: ${fatigue}.`,
    `ML availability: ${mlStatus}.`,
  ].join(" ");
}

export function buildLearningInsights(
  memory: PerformanceMemory,
  options: {
    mlAvailability?: MLAvailability;
    recentLimit?: number;
    styleLimit?: number;
    topicLimit?: number;
  } = {},
): LearningInsights {
  const entries = sortEntriesNewestFirst(memory.entries);
  const topStyles = summarizeTopStyles(entries, options.styleLimit ?? 3);
  const winningTopics = summarizeWinningTopics(
    entries,
    options.topicLimit ?? 3,
  );
  const topicFatigue = detectTopicFatigue(entries, options.recentLimit ?? 6);
  const mlAvailability = options.mlAvailability ?? checkMLAvailability();

  const insights: LearningInsights = {
    updatedAt: memory.updatedAt,
    topStyles,
    winningTopics,
    topicFatigue,
    mlAvailability,
    recommendations: {
      leanStyles: topStyles.map((entry) => entry.style),
      leanTopics: winningTopics.map((entry) => entry.topic),
      avoidTopics: topicFatigue
        .filter((entry) => entry.action === "avoid")
        .map((entry) => entry.topic),
      reduceTopics: topicFatigue
        .filter((entry) => entry.action === "reduce")
        .map((entry) => entry.topic),
    },
    promptContext: "",
  };

  insights.promptContext = buildLearningPromptContext(insights);
  return insights;
}

export function buildLearningReport(
  memory: PerformanceMemory,
  insights = buildLearningInsights(memory),
): LearningReport {
  const status = memory.lastRefreshStatus === "live" ? "live" : "fallback";
  const leanStyles = insights.recommendations.leanStyles;
  const avoidTopics = insights.recommendations.avoidTopics;
  const reduceTopics = insights.recommendations.reduceTopics;
  const winningTopics = insights.recommendations.leanTopics;

  const weeklyRecommendations = [
    leanStyles.length
      ? `Lean into ${leanStyles.slice(0, 2).join(" + ")} style for the next weekly cycle.`
      : "Keep collecting post receipts before changing style mix.",
    winningTopics.length
      ? `Prioritize ${winningTopics.slice(0, 2).join(" + ")} while they are still pulling signal.`
      : "Seed more varied Base/x402/agentic topics so the learner has a stronger sample.",
    avoidTopics.length
      ? `Temporarily avoid ${avoidTopics.join(" + ")} to prevent audience fatigue.`
      : reduceTopics.length
        ? `Reduce ${reduceTopics.join(" + ")} frequency and rotate in fresh partner/build updates.`
        : "No major fatigue detected; keep cadence varied and human.",
  ];

  return {
    updatedAt: memory.updatedAt,
    status,
    sampleSize: memory.entries.length,
    promptContext: insights.promptContext,
    weeklyRecommendations,
    adminOnly: {
      topLessons: [
        `${memory.entries.length} receipt${memory.entries.length === 1 ? "" : "s"} currently feeding prompt tuning.`,
        `${insights.topStyles[0]?.style ?? "No"} style is the current top performer.`,
        `${insights.topicFatigue.length} topic fatigue warning${insights.topicFatigue.length === 1 ? "" : "s"} active.`,
      ],
      modelStatus: insights.mlAvailability.available
        ? `${insights.mlAvailability.status}:${insights.mlAvailability.modelVersion}:${insights.mlAvailability.accuracy}`
        : insights.mlAvailability.status,
      needsLiveMetrics: status !== "live",
    },
  };
}

export function asArray(value: unknown): JsonRecord[] {
  return Array.isArray(value)
    ? value.filter(
        (item): item is JsonRecord =>
          Boolean(item) && typeof item === "object" && !Array.isArray(item),
      )
    : [];
}

export function toTime(value: unknown) {
  const time = new Date(
    typeof value === "string" || typeof value === "number" ? value : 0,
  ).getTime();
  return Number.isFinite(time) ? time : 0;
}

export function summarizeRecent(
  items: JsonRecord[],
  timestampKey: string,
  windowMs: number,
  now: Date = new Date(),
) {
  const cutoff = now.getTime() - windowMs;
  return items.filter((item) => toTime(item[timestampKey]) >= cutoff);
}

export function flattenWatchlistHandles(watchlist: JsonRecord) {
  const lanes =
    watchlist.lanes &&
    typeof watchlist.lanes === "object" &&
    !Array.isArray(watchlist.lanes)
      ? (watchlist.lanes as Record<string, { handles?: unknown }>)
      : {};
  const handles = Object.values(lanes).flatMap((lane) =>
    Array.isArray(lane?.handles) ? lane.handles : [],
  );
  return Array.from(
    new Set(
      handles
        .map((handle) => String(handle).replace(/^@/, "").trim())
        .filter(Boolean),
    ),
  );
}

export function engagementTypeCounts(log: JsonRecord[]) {
  return log.reduce<Record<string, number>>((acc, entry) => {
    const type = typeof entry.type === "string" ? entry.type : "unknown";
    acc[type] = (acc[type] ?? 0) + 1;
    return acc;
  }, {});
}

function normalizePerformanceMetrics(value: unknown): Partial<PerformanceMetrics> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const metrics = value as JsonRecord;
  return {
    impressions: Number(metrics.impressions ?? 0) || 0,
    likes: Number(metrics.likes ?? 0) || 0,
    shares: Number(metrics.shares ?? 0) || 0,
    replies: Number(metrics.replies ?? 0) || 0,
  };
}

function buildAdminSocialObservability(
  posts: JsonRecord[],
  learningMemory: PerformanceMemory,
): AdminSocialObservability {
  const postsWithSyncedMetrics = posts.filter((post) => {
    return typeof post.metricsSyncedAt === "string" && post.metrics !== undefined;
  });
  const syncedLivePosts = postsWithSyncedMetrics.filter((post) => !post.dryRun);
  const pendingLivePosts = posts.filter(
    (post) => !post.dryRun && typeof post.metricsSyncedAt !== "string",
  );
  const dryRunSyncedPosts = postsWithSyncedMetrics.filter((post) => post.dryRun);
  const learningInsights = buildLearningInsights(learningMemory);
  const learningReport = buildLearningReport(learningMemory, learningInsights);
  const feedbackStatus =
    learningMemory.lastRefreshStatus === "live"
      ? "learning-live"
      : postsWithSyncedMetrics.length > 0
        ? "collecting-metrics"
        : "needs-live-metrics";
  const actionLabel =
    feedbackStatus === "learning-live"
      ? "Use live winners in next prompts"
      : feedbackStatus === "collecting-metrics"
        ? "Refresh learning memory from synced receipts"
        : "Collect live post metrics before changing cadence";

  const abPosts = posts.filter(
    (post) => post.abTest && typeof post.abTest === "object" && !Array.isArray(post.abTest),
  );
  const abTesting = abPosts.reduce<AdminSocialObservability["abTesting"]>(
    (acc, post) => {
      const abTest = post.abTest as JsonRecord;
      const variant = String(abTest.variant ?? "unknown");
      acc.byVariant[variant] = (acc.byVariant[variant] ?? 0) + 1;
      if (typeof abTest.resultRecordedAt === "string") {
        acc.recorded += 1;
        if (
          !acc.latestRecordedAt ||
          toTime(abTest.resultRecordedAt) > toTime(acc.latestRecordedAt)
        ) {
          acc.latestRecordedAt = abTest.resultRecordedAt;
        }
      } else {
        acc.pending += 1;
        if (
          typeof abTest.testId === "string" &&
          !acc.pendingTestIds.includes(abTest.testId)
        ) {
          acc.pendingTestIds.push(abTest.testId);
        }
      }
      return acc;
    },
    {
      total: abPosts.length,
      recorded: 0,
      pending: 0,
      latestRecordedAt: null,
      byVariant: {},
      pendingTestIds: [],
    },
  );

  const latestSyncedPosts = syncedLivePosts
    .slice()
    .sort((a, b) => toTime(b.metricsSyncedAt) - toTime(a.metricsSyncedAt))
    .slice(0, 5)
    .map((post): SyncedPostPreview => {
      const metrics = normalizePerformanceMetrics(post.metrics);
      const abTest =
        post.abTest && typeof post.abTest === "object" && !Array.isArray(post.abTest)
          ? (post.abTest as JsonRecord)
          : null;
      return {
        tweetId: post.tweetId ?? post.id,
        text: post.text,
        style: post.style,
        platform: post.platform ?? "twitter",
        postedAt: post.postedAt,
        metricsSyncedAt: post.metricsSyncedAt,
        metrics,
        engagementScore: scorePerformanceMetrics(metrics),
        ...(abTest
          ? {
              abTest: {
                testId: abTest.testId,
                variantId: abTest.variantId,
                variant: abTest.variant,
                resultRecorded: typeof abTest.resultRecordedAt === "string",
                resultRecordedAt: abTest.resultRecordedAt,
              },
            }
          : {}),
      };
    });

  return {
    metricsSync: {
      lastSyncedAt: postsWithSyncedMetrics.reduce<string | null>((latest, post) => {
        const syncedAt = typeof post.metricsSyncedAt === "string" ? post.metricsSyncedAt : null;
        if (!syncedAt) return latest;
        return !latest || toTime(syncedAt) > toTime(latest) ? syncedAt : latest;
      }, null),
      syncedLivePosts: syncedLivePosts.length,
      pendingLivePosts: pendingLivePosts.length,
      dryRunSyncedPosts: dryRunSyncedPosts.length,
      learningStatus: learningMemory.lastRefreshStatus ?? "unknown",
      learningSampleSize: learningMemory.entries.length,
    },
    feedbackLoop: {
      status: feedbackStatus,
      actionLabel,
      promptContext: learningInsights.promptContext,
      leanStyles: learningInsights.recommendations.leanStyles,
      leanTopics: learningInsights.recommendations.leanTopics,
      reduceTopics: learningInsights.recommendations.reduceTopics,
      avoidTopics: learningInsights.recommendations.avoidTopics,
      weeklyRecommendations: learningReport.weeklyRecommendations,
    },
    abTesting,
    latestSyncedPosts,
  };
}

export function normalizeLearningMemory(value: JsonRecord): PerformanceMemory {
  return {
    updatedAt:
      typeof value.updatedAt === "string"
        ? value.updatedAt
        : new Date().toISOString(),
    lastRefreshAt:
      typeof value.lastRefreshAt === "string" ? value.lastRefreshAt : null,
    lastLiveSyncAt:
      typeof value.lastLiveSyncAt === "string" ? value.lastLiveSyncAt : null,
    lastRefreshStatus: value.lastRefreshStatus === "live" ? "live" : "fallback",
    entries: Array.isArray(value.entries)
      ? (value.entries.filter(
          (entry): entry is PerformanceMemory["entries"][number] =>
            Boolean(entry) &&
            typeof entry === "object" &&
            !Array.isArray(entry),
        ) as PerformanceMemory["entries"])
      : [],
  };
}

function normalizeVisualPlan(
  value: unknown,
): Omit<VisualPlanSummary, "postedAt" | "tweetId" | "text"> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const plan = value as JsonRecord;
  if (typeof plan.mode !== "string") return null;
  return {
    shouldGenerate: Boolean(plan.shouldGenerate),
    mode: plan.mode,
    ...(typeof plan.reason === "string" ? { reason: plan.reason } : {}),
    ...(typeof plan.prompt === "string" ? { prompt: plan.prompt } : {}),
    ...(typeof plan.aspectRatio === "string"
      ? { aspectRatio: plan.aspectRatio }
      : {}),
    ...(typeof plan.platform === "string" ? { platform: plan.platform } : {}),
  };
}

function summarizeVisualPlans(posts: JsonRecord[]) {
  const latest = posts
    .slice()
    .sort((a, b) => toTime(b.postedAt) - toTime(a.postedAt))
    .map((post): VisualPlanSummary | null => {
      const plan = normalizeVisualPlan(post.visualPlan);
      if (!plan) return null;
      return {
        ...plan,
        postedAt: typeof post.postedAt === "string" ? post.postedAt : undefined,
        tweetId: post.tweetId ?? post.id,
        text: post.text,
      };
    })
    .filter((plan): plan is VisualPlanSummary => plan !== null)
    .slice(0, 10);

  const byMode = latest.reduce<Record<string, number>>((acc, plan) => {
    acc[plan.mode] = (acc[plan.mode] ?? 0) + 1;
    return acc;
  }, {});

  return {
    totalPlanned: posts.filter((post) => normalizeVisualPlan(post.visualPlan))
      .length,
    generateReady: posts.filter(
      (post) => normalizeVisualPlan(post.visualPlan)?.mode === "generate",
    ).length,
    byMode,
    latest,
  };
}

function normalizeAutonomyDecisionReceipt(
  value: unknown,
): AutonomyDecisionReceiptPreview | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const receipt = value as JsonRecord;
  if (receipt.kind !== "autonomy_decision_receipt") return null;

  const summary =
    receipt.summary &&
    typeof receipt.summary === "object" &&
    !Array.isArray(receipt.summary)
      ? (receipt.summary as JsonRecord)
      : {};
  const review =
    receipt.review &&
    typeof receipt.review === "object" &&
    !Array.isArray(receipt.review)
      ? (receipt.review as JsonRecord)
      : {};
  const sideEffects =
    receipt.sideEffects &&
    typeof receipt.sideEffects === "object" &&
    !Array.isArray(receipt.sideEffects)
      ? (receipt.sideEffects as JsonRecord)
      : {};

  return {
    kind: "autonomy_decision_receipt",
    generatedAt:
      typeof receipt.generatedAt === "string"
        ? receipt.generatedAt
        : new Date(0).toISOString(),
    source: sanitizeAutonomyReceiptText(receipt.source, "autonomy planner"),
    summary: {
      ...(typeof summary.status === "string"
        ? { status: sanitizeAutonomyReceiptText(summary.status, "unknown") }
        : {}),
      ...(typeof summary.planStatus === "string"
        ? { planStatus: sanitizeAutonomyReceiptText(summary.planStatus, "unknown") }
        : {}),
      ...(typeof summary.autonomyTier === "string"
        ? {
            autonomyTier: sanitizeAutonomyReceiptText(
              summary.autonomyTier,
              "review_first",
            ),
          }
        : {}),
      ...(typeof summary.sleepWakeState === "string"
        ? {
            sleepWakeState: sanitizeAutonomyReceiptText(
              summary.sleepWakeState,
              "unknown",
            ),
          }
        : {}),
      dailyGoalCount: safeMetricNumber(summary.dailyGoalCount),
      weeklyGoalCount: safeMetricNumber(summary.weeklyGoalCount),
      recommendedActionCount: safeMetricNumber(summary.recommendedActionCount),
    },
    review: {
      status: sanitizeAutonomyReceiptText(review.status, "pending_review"),
      ...(typeof review.operator === "string"
        ? { operator: sanitizeAutonomyReceiptText(review.operator, "operator") }
        : {}),
      ...(typeof review.note === "string"
        ? { note: sanitizeAutonomyReceiptText(review.note, "review note") }
        : {}),
    },
    sideEffects: {
      livePostExecuted: sideEffects.livePostExecuted === true,
      tradeExecuted: sideEffects.tradeExecuted === true,
      providerCallExecuted: sideEffects.providerCallExecuted === true,
    },
    safetyGates: asStringArray(receipt.safetyGates).slice(0, 8),
    recommendedActions: asStringArray(receipt.recommendedActions).slice(0, 8),
    constraints: asStringArray(receipt.constraints).slice(0, 8),
  };
}

function safeMetricNumber(value: unknown): number {
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function positiveMetricNumber(value: unknown): number | null {
  if (typeof value === "undefined" || value === null) return null;
  const numeric = safeMetricNumber(value);
  return numeric > 0 ? numeric : null;
}

function resolveMaxRuntimeMinutesFromEnv(env: Record<string, string | undefined>): number | null {
  const maxRuntimeMs = positiveMetricNumber(env.SOCIAL_MAX_RUNTIME_MS);
  if (maxRuntimeMs !== null) return Math.round(maxRuntimeMs / (60 * 1000));

  const maxRuntimeSeconds = positiveMetricNumber(env.SOCIAL_MAX_RUNTIME_SECONDS);
  if (maxRuntimeSeconds !== null) return Math.round(maxRuntimeSeconds / 60);

  return positiveMetricNumber(env.SOCIAL_MAX_RUNTIME_MINUTES);
}

function loadAutonomyDecisionReceipts(path: string) {
  try {
    const raw = JSON.parse(readFileSync(path, "utf-8")) as unknown;
    const values = Array.isArray(raw)
      ? raw
      : raw && typeof raw === "object" && Array.isArray((raw as JsonRecord).receipts)
        ? ((raw as JsonRecord).receipts as unknown[])
        : [];
    const receipts = values
      .map(normalizeAutonomyDecisionReceipt)
      .filter(
        (receipt): receipt is AutonomyDecisionReceiptPreview => receipt !== null,
      )
      .sort((a, b) => toTime(b.generatedAt) - toTime(a.generatedAt));
    return receipts;
  } catch {
    return [];
  }
}

function normalizeLiveWindowMode(value: unknown): SocialLiveWindowReceiptPreview["mode"] {
  return value === "dry-run" || value === "live" || value === "listener-only"
    ? value
    : "unknown";
}

function normalizeLiveWindowEvent(value: unknown): SocialLiveWindowReceiptPreview["event"] {
  return value === "started" || value === "bounded_runtime_reached" || value === "stopped"
    ? value
    : "unknown";
}

function normalizeSocialLiveWindowReceipt(value: unknown): SocialLiveWindowReceiptPreview | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const receipt = value as JsonRecord;
  if (receipt.kind !== "social_live_window_receipt") return null;

  const windowData =
    receipt.window && typeof receipt.window === "object" && !Array.isArray(receipt.window)
      ? (receipt.window as JsonRecord)
      : {};
  const sideEffects =
    receipt.sideEffects && typeof receipt.sideEffects === "object" && !Array.isArray(receipt.sideEffects)
      ? (receipt.sideEffects as JsonRecord)
      : {};

  return {
    kind: "social_live_window_receipt",
    event: normalizeLiveWindowEvent(receipt.event),
    generatedAt:
      typeof receipt.generatedAt === "string" ? receipt.generatedAt : new Date(0).toISOString(),
    source: sanitizeAutonomyReceiptText(receipt.source, "social engine"),
    mode: normalizeLiveWindowMode(receipt.mode),
    window: {
      startedAt: typeof windowData.startedAt === "string" ? windowData.startedAt : null,
      maxRuntimeMinutes:
        windowData.maxRuntimeMinutes === null || typeof windowData.maxRuntimeMinutes === "undefined"
          ? null
          : safeMetricNumber(windowData.maxRuntimeMinutes),
      selfStopConfigured: windowData.selfStopConfigured === true,
    },
    sideEffects: {
      livePostingEnabled: sideEffects.livePostingEnabled === true,
      safeOnlyReplies: sideEffects.safeOnlyReplies === true,
      backlogRepliesEnabled: sideEffects.backlogRepliesEnabled === true,
      visualEngineEnabled: sideEffects.visualEngineEnabled === true,
    },
  };
}

function loadLiveWindowReceipts(path: string) {
  try {
    const raw = JSON.parse(readFileSync(path, "utf-8")) as unknown;
    const values = Array.isArray(raw)
      ? raw
      : raw && typeof raw === "object" && Array.isArray((raw as JsonRecord).receipts)
        ? ((raw as JsonRecord).receipts as unknown[])
        : [];
    return values
      .map(normalizeSocialLiveWindowReceipt)
      .filter((receipt): receipt is SocialLiveWindowReceiptPreview => receipt !== null)
      .sort((a, b) => toTime(b.generatedAt) - toTime(a.generatedAt));
  } catch {
    return [];
  }
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function addMinutes(iso: string, minutes: number): string | null {
  const startMs = toTime(iso);
  if (!startMs || !Number.isFinite(minutes) || minutes <= 0) return null;
  return new Date(startMs + minutes * 60 * 1000).toISOString();
}

function buildLiveWindowCard(options: {
  latestReceipt: SocialLiveWindowReceiptPreview | null;
  mode: SocialLiveWindowReceiptPreview["mode"];
  livePosts24h: number;
  blocked24h: number;
  safeOnlyReplies: boolean;
  backlogRepliesEnabled: boolean;
  visualEngineEnabled: boolean;
  selfStopConfigured: boolean;
  maxRuntimeMinutes: number | null;
  now: Date;
}): SocialLiveWindowCard {
  const startedAt = options.latestReceipt?.window.startedAt ?? null;
  const startedMs = startedAt ? toTime(startedAt) : 0;
  const maxRuntimeMinutes = options.maxRuntimeMinutes;
  const latestEvent = options.latestReceipt?.event;
  const isStopped = latestEvent === "bounded_runtime_reached" || latestEvent === "stopped";
  const elapsedMinutes = startedMs
    ? Math.max(
        0,
        Math.round(
          (((isStopped ? toTime(options.latestReceipt?.generatedAt) : 0) ||
            options.now.getTime()) -
            startedMs) /
            (60 * 1000),
        ),
      )
    : null;
  const remainingMinutes =
    elapsedMinutes !== null && maxRuntimeMinutes !== null
      ? Math.max(0, maxRuntimeMinutes - elapsedMinutes)
      : null;
  const progressPercent =
    elapsedMinutes !== null && maxRuntimeMinutes !== null && maxRuntimeMinutes > 0
      ? clampPercent((elapsedMinutes / maxRuntimeMinutes) * 100)
      : 0;
  const state: SocialLiveWindowCard["state"] = !options.latestReceipt
    ? "idle"
    : latestEvent === "bounded_runtime_reached" || latestEvent === "stopped"
      ? "self-stopped"
      : options.selfStopConfigured
        ? "active"
        : "missing-self-stop";
  const tone: SocialLiveWindowCard["tone"] =
    state === "self-stopped"
      ? "safe"
      : state === "active"
        ? "live"
        : state === "missing-self-stop"
          ? "warning"
          : "muted";
  const statusLabel =
    state === "self-stopped"
      ? "Self-stopped cleanly"
      : state === "active"
        ? "Live window active"
        : state === "missing-self-stop"
          ? "Self-stop missing"
          : "Awaiting live window";

  return {
    state,
    statusLabel,
    tone,
    mode: options.mode,
    startedAt,
    endsAt:
      startedAt && maxRuntimeMinutes !== null
        ? addMinutes(startedAt, maxRuntimeMinutes)
        : null,
    elapsedMinutes,
    remainingMinutes,
    progressPercent,
    livePosts24h: options.livePosts24h,
    blocked24h: options.blocked24h,
    selfStopConfigured: options.selfStopConfigured,
    safeOnlyReplies: options.safeOnlyReplies,
    backlogRepliesEnabled: options.backlogRepliesEnabled,
    visualEngineEnabled: options.visualEngineEnabled,
  };
}

export function buildAdminSocialMetricsData(source: AdminSocialMetricsSource) {
  const now = source.now ?? new Date();
  const env = source.env ?? process.env;
  const posts = asArray(source.posts);
  const engagementLog = asArray(source.engagementLog);
  const watchlist =
    source.watchlist &&
    typeof source.watchlist === "object" &&
    !Array.isArray(source.watchlist)
      ? source.watchlist
      : {};
  const posts24h = summarizeRecent(posts, "postedAt", 24 * 60 * 60 * 1000, now);
  const posts7d = summarizeRecent(
    posts,
    "postedAt",
    7 * 24 * 60 * 60 * 1000,
    now,
  );
  const engagement24h = summarizeRecent(
    engagementLog,
    "timestamp",
    24 * 60 * 60 * 1000,
    now,
  );
  const engagement7d = summarizeRecent(
    engagementLog,
    "timestamp",
    7 * 24 * 60 * 60 * 1000,
    now,
  );
  const latestPosts = posts
    .slice()
    .sort((a, b) => toTime(b.postedAt) - toTime(a.postedAt))
    .slice(0, 10)
    .map((post) => ({
      tweetId: post.tweetId ?? post.id,
      text: post.text,
      style: post.style,
      platform: post.platform ?? "twitter",
      dryRun: Boolean(post.dryRun),
      postedAt: post.postedAt,
      visualPlan: normalizeVisualPlan(post.visualPlan),
    }));
  const latestEngagement = engagementLog
    .slice()
    .sort((a, b) => toTime(b.timestamp) - toTime(a.timestamp))
    .slice(0, 10)
    .map((entry) => ({
      tweetId: entry.tweetId,
      type: entry.type,
      targetTweetId: entry.targetTweetId,
      replyText: entry.replyText,
      reason: entry.reason,
      timestamp: entry.timestamp,
    }));
  const learningMemory = normalizeLearningMemory(source.performanceMemory);
  const observability = buildAdminSocialObservability(posts, learningMemory);
  const learningReport = buildLearningReport(
    learningMemory,
    buildLearningInsights(learningMemory),
  );
  const autonomyDecisionReceipts = loadAutonomyDecisionReceipts(
    source.autonomyDecisionReceiptsPath ?? DEFAULT_AUTONOMY_DECISION_RECEIPTS_PATH,
  );
  const liveWindowReceipts = loadLiveWindowReceipts(
    source.liveWindowReceiptsPath ?? DEFAULT_LIVE_WINDOW_RECEIPTS_PATH,
  );
  const latestLiveWindowReceipt = liveWindowReceipts[0] ?? null;
  const latestLivePost = latestPosts.find((post) => post.dryRun === false) ?? null;
  const livePosts24h = posts24h.filter((post) => !post.dryRun).length;
  const blocked24h = engagement24h.filter((entry) => entry.type === "skipped").length;
  const liveWindowMode =
    latestLiveWindowReceipt?.mode ?? (env.SOCIAL_DRY_RUN === "false" ? "live" : "dry-run");
  const safeOnlyReplies =
    latestLiveWindowReceipt?.sideEffects.safeOnlyReplies ??
    env.SOCIAL_AUTO_REPLY_TIER === "safe_only";
  const backlogRepliesEnabled =
    latestLiveWindowReceipt?.sideEffects.backlogRepliesEnabled ??
    env.SOCIAL_REPLY_TO_EXISTING_BACKLOG === "true";
  const visualEngineEnabled =
    latestLiveWindowReceipt?.sideEffects.visualEngineEnabled ??
    env.VISUAL_ENGINE_ENABLED === "true";
  const maxRuntimeMinutesFromEnv = resolveMaxRuntimeMinutesFromEnv(env);
  const selfStopConfigured =
    latestLiveWindowReceipt?.window.selfStopConfigured ??
    maxRuntimeMinutesFromEnv !== null;
  const maxRuntimeMinutes =
    latestLiveWindowReceipt?.window.maxRuntimeMinutes ?? maxRuntimeMinutesFromEnv;
  const liveWindowCard = buildLiveWindowCard({
    latestReceipt: latestLiveWindowReceipt,
    mode: liveWindowMode,
    livePosts24h,
    blocked24h,
    safeOnlyReplies,
    backlogRepliesEnabled,
    visualEngineEnabled,
    selfStopConfigured,
    maxRuntimeMinutes,
    now,
  });

  return {
    timestamp: now.toISOString(),
    social: {
      account: env.TWITTER_USERNAME
        ? `@${env.TWITTER_USERNAME.replace(/^@/, "")}`
        : "@D0xedDevi0",
      dryRun: env.SOCIAL_DRY_RUN !== "false",
      schedulerEnabled: env.SOCIAL_ENABLE_SCHEDULED_POSTS === "true",
      listenerEnabled: env.SOCIAL_ENABLE_MENTION_LISTENER !== "false",
      pollIntervalMinutes: Number(env.SOCIAL_MENTION_POLL_INTERVAL_MINUTES ?? 3),
    },
    posting: {
      total: posts.length,
      live: posts.filter((p) => !p.dryRun).length,
      dryRun: posts.filter((p) => p.dryRun).length,
      posts24h: posts24h.length,
      posts7d: posts7d.length,
      lastPostAt: posts.length ? (latestPosts[0]?.postedAt ?? null) : null,
      latest: latestPosts,
    },
    visual: summarizeVisualPlans(posts),
    engagement: {
      total: engagementLog.length,
      last24h: engagement24h.length,
      last7d: engagement7d.length,
      byType: engagementTypeCounts(engagementLog),
      byType24h: engagementTypeCounts(engagement24h),
      latest: latestEngagement,
    },
    safety: {
      killSwitch: source.killSwitch,
      circuitBreaker: source.circuitBreaker,
    },
    watchlist: {
      version: typeof watchlist.version === "number" ? watchlist.version : null,
      updatedAt:
        typeof watchlist.updatedAt === "string" ? watchlist.updatedAt : null,
      lanes: watchlist.lanes ?? {},
      handles: flattenWatchlistHandles(watchlist),
      engagementPolicy: watchlist.engagementPolicy ?? {},
    },
    learning: {
      memory: source.performanceMemory,
      report: learningReport,
    },
    observability,
    autonomy: {
      receipts: {
        total: autonomyDecisionReceipts.length,
        pendingReview: autonomyDecisionReceipts.filter(
          (receipt) => receipt.review.status === "pending_review",
        ).length,
        latest: autonomyDecisionReceipts[0] ?? null,
      },
      safety: {
        reviewFirst:
          autonomyDecisionReceipts[0]?.summary.autonomyTier === "review_first",
        livePostExecuted: autonomyDecisionReceipts.some(
          (receipt) => receipt.sideEffects.livePostExecuted,
        ),
        tradeExecuted: autonomyDecisionReceipts.some(
          (receipt) => receipt.sideEffects.tradeExecuted,
        ),
        providerCallExecuted: autonomyDecisionReceipts.some(
          (receipt) => receipt.sideEffects.providerCallExecuted,
        ),
      },
    },
    liveWindow: {
      receipts: {
        total: liveWindowReceipts.length,
        started: liveWindowReceipts.filter((receipt) => receipt.event === "started").length,
        selfStopped: liveWindowReceipts.filter(
          (receipt) => receipt.event === "bounded_runtime_reached",
        ).length,
        latest: latestLiveWindowReceipt,
      },
      recap: {
        mode: liveWindowMode,
        livePosts24h,
        blocked24h,
        latestLivePost,
        safeOnlyReplies,
        backlogRepliesEnabled,
        visualEngineEnabled,
        selfStopConfigured,
        maxRuntimeMinutes,
      },
      card: liveWindowCard,
    },
  };
}
