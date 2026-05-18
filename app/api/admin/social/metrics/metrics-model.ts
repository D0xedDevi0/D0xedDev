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

export interface AdminSocialMetricsSource {
  posts: JsonRecord[];
  engagementLog: JsonRecord[];
  performanceMemory: JsonRecord;
  watchlist: JsonRecord;
  killSwitch: JsonRecord;
  circuitBreaker: JsonRecord;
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

function roundScore(value: number): number {
  return Math.round(value * 100) / 100;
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
  const learningReport = buildLearningReport(
    learningMemory,
    buildLearningInsights(learningMemory),
  );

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
  };
}
