/**
 * Admin Social Metrics — local model helpers.
 *
 * These helpers were previously imported from
 * `@/skills/social-engine/scripts/social-learning`, but that path is excluded
 * by `.vercelignore` (the `skills/` directory is not uploaded to Vercel).
 * Importing it from `app/**` breaks the production build even when local
 * builds pass.
 *
 * To keep the API route's runtime behavior unchanged while restoring a clean
 * Vercel deploy, the small set of helpers actually used by the metrics route
 * is co-located here. The implementations are intentionally a faithful copy of
 * the originals in `skills/social-engine/scripts/social-learning.ts`.
 *
 * If you change behavior here, please mirror the change in the source skill so
 * the admin dashboard and the live engine stay in sync.
 */

import { existsSync, readFileSync } from "fs";
import { resolve } from "path";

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
  metrics: PerformanceMetrics;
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
  return scorePerformanceMetrics(entry.metrics);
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

    current.totalScore += scorePerformanceEntry(entry);
    current.sampleSize += 1;
    current.lastSeenAt = Math.max(
      current.lastSeenAt,
      new Date(entry.createdAt).getTime(),
    );
    if (new Date(entry.createdAt).getTime() >= current.lastSeenAt) {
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
