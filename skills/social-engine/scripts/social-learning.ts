/**
 * Social Engine — Social Learning
 *
 * Maintains lightweight performance memory for recent social posts and derives
 * learning insights that can be threaded into prompt construction.
 */

import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ContentStyle } from './content-generator.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PERFORMANCE_MEMORY_PATH = resolve(
  __dirname,
  '..',
  'data',
  'performance-memory.json',
);
const ENGAGEMENT_LOG_PATH = resolve(__dirname, '..', 'data', 'engagement-log.json');
const POSTED_TWEETS_PATH = resolve(__dirname, '..', 'data', 'posted-tweets.json');
const ML_METRICS_PATH = resolve(__dirname, '../../../ml/models/metrics.json');

export const DEFAULT_SCORE_WEIGHTS = {
  impressions: 0.05,
  likes: 1,
  shares: 3,
  replies: 4,
} as const;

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
  lastRefreshStatus?: 'live' | 'fallback';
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
  action: 'avoid' | 'reduce';
}

export interface MLAvailability {
  available: boolean;
  status: 'trained' | 'untrained' | 'unknown';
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
  status: 'live' | 'fallback';
  sampleSize: number;
  promptContext: string;
  weeklyRecommendations: string[];
  adminOnly: {
    topLessons: string[];
    modelStatus: string;
    needsLiveMetrics: boolean;
  };
}

export interface RefreshPerformanceMemoryOptions {
  now?: string;
  maxEntries?: number;
  fetchLiveMetrics?: () => Promise<PerformanceMemoryEntry[] | null | undefined>;
}

export interface RefreshPerformanceMemoryResult {
  memory: PerformanceMemory;
  insights: LearningInsights;
  usedLiveMetrics: boolean;
  fallbackReason?: string;
}

interface EngagementLogEntry {
  id?: string;
  topic?: string;
  style?: ContentStyle;
  source?: string;
  text?: string;
  createdAt?: string;
  postedAt?: string;
  likes?: number;
  shares?: number;
  retweets?: number;
  replies?: number;
  comments?: number;
  impressions?: number;
}

export interface PostedTweetLogEntry {
  id: string;
  topic?: string;
  style?: ContentStyle;
  source?: string;
  text?: string;
  postedAt?: string;
}

function roundScore(value: number): number {
  return Math.round(value * 100) / 100;
}

function normalizeTopic(topic: string): string {
  return topic.trim().toLowerCase().replace(/\s+/g, ' ');
}

function sortEntriesNewestFirst(entries: PerformanceMemoryEntry[]): PerformanceMemoryEntry[] {
  return [...entries].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

function dedupeEntries(entries: PerformanceMemoryEntry[]): PerformanceMemoryEntry[] {
  const seen = new Set<string>();
  const deduped: PerformanceMemoryEntry[] = [];

  for (const entry of sortEntriesNewestFirst(entries)) {
    const key = entry.id || `${entry.createdAt}:${entry.style}:${normalizeTopic(entry.topic)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(entry);
  }

  return deduped;
}

export function scorePerformanceMetrics(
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

export function scorePerformanceEntry(entry: PerformanceMemoryEntry): number {
  return scorePerformanceMetrics(entry.metrics);
}

export function summarizeTopStyles(
  entries: PerformanceMemoryEntry[],
  limit = 3,
): StyleSummary[] {
  const grouped = new Map<ContentStyle, { totalScore: number; sampleSize: number }>();

  for (const entry of entries) {
    const current = grouped.get(entry.style) ?? { totalScore: 0, sampleSize: 0 };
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

export function summarizeWinningTopics(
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

export function detectTopicFatigue(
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
    .map((item): TopicFatigue => ({
      topic: item.topic,
      count: item.count,
      action: item.count >= 3 ? 'avoid' : 'reduce',
    }))
    .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic));
}

export function checkMLAvailability(): MLAvailability {
  if (!existsSync(ML_METRICS_PATH)) {
    return {
      available: false,
      status: 'unknown',
      modelVersion: 'n/a',
      accuracy: 0,
      trainedAt: null,
    };
  }

  try {
    const raw = readFileSync(ML_METRICS_PATH, 'utf-8');
    const metrics = JSON.parse(raw) as {
      accuracy?: number;
      trainedAt?: string;
      modelVersion?: string;
    };

    const trainedAt = metrics.trainedAt ?? null;
    return {
      available: trainedAt !== null,
      status: trainedAt ? 'trained' : 'untrained',
      modelVersion: metrics.modelVersion ?? 'v1',
      accuracy: roundScore(metrics.accuracy ?? 0),
      trainedAt,
    };
  } catch {
    return {
      available: false,
      status: 'unknown',
      modelVersion: 'n/a',
      accuracy: 0,
      trainedAt: null,
    };
  }
}

export function buildLearningPromptContext(insights: LearningInsights): string {
  const topStyles = insights.topStyles.length
    ? insights.topStyles
        .map((entry) => `${entry.style} (avg ${entry.averageScore})`)
        .join(', ')
    : 'none yet';
  const winningTopics = insights.winningTopics.length
    ? insights.winningTopics.map((entry) => entry.topic).join(', ')
    : 'none yet';
  const fatigue = insights.topicFatigue.length
    ? insights.topicFatigue
        .map((entry) => `${entry.action} ${entry.topic}`)
        .join('; ')
    : 'none';
  const mlStatus = insights.mlAvailability.available
    ? `${insights.mlAvailability.status} (${insights.mlAvailability.modelVersion}, acc ${insights.mlAvailability.accuracy})`
    : insights.mlAvailability.status;

  return [
    `Recent winning styles: ${topStyles}.`,
    `Recent winning topics: ${winningTopics}.`,
    `Topic fatigue: ${fatigue}.`,
    `ML availability: ${mlStatus}.`,
  ].join(' ');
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
  const winningTopics = summarizeWinningTopics(entries, options.topicLimit ?? 3);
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
        .filter((entry) => entry.action === 'avoid')
        .map((entry) => entry.topic),
      reduceTopics: topicFatigue
        .filter((entry) => entry.action === 'reduce')
        .map((entry) => entry.topic),
    },
    promptContext: '',
  };

  insights.promptContext = buildLearningPromptContext(insights);
  return insights;
}

export function buildLearningReport(
  memory: PerformanceMemory,
  insights = buildLearningInsights(memory),
): LearningReport {
  const status = memory.lastRefreshStatus === 'live' ? 'live' : 'fallback';
  const leanStyles = insights.recommendations.leanStyles;
  const avoidTopics = insights.recommendations.avoidTopics;
  const reduceTopics = insights.recommendations.reduceTopics;
  const winningTopics = insights.recommendations.leanTopics;

  const weeklyRecommendations = [
    leanStyles.length
      ? `Lean into ${leanStyles.slice(0, 2).join(' + ')} style for the next weekly cycle.`
      : 'Keep collecting post receipts before changing style mix.',
    winningTopics.length
      ? `Prioritize ${winningTopics.slice(0, 2).join(' + ')} while they are still pulling signal.`
      : 'Seed more varied Base/x402/agentic topics so the learner has a stronger sample.',
    avoidTopics.length
      ? `Temporarily avoid ${avoidTopics.join(' + ')} to prevent audience fatigue.`
      : reduceTopics.length
        ? `Reduce ${reduceTopics.join(' + ')} frequency and rotate in fresh partner/build updates.`
        : 'No major fatigue detected; keep cadence varied and human.',
  ];

  return {
    updatedAt: memory.updatedAt,
    status,
    sampleSize: memory.entries.length,
    promptContext: insights.promptContext,
    weeklyRecommendations,
    adminOnly: {
      topLessons: [
        `${memory.entries.length} receipt${memory.entries.length === 1 ? '' : 's'} currently feeding prompt tuning.`,
        `${insights.topStyles[0]?.style ?? 'No'} style is the current top performer.`,
        `${insights.topicFatigue.length} topic fatigue warning${insights.topicFatigue.length === 1 ? '' : 's'} active.`,
      ],
      modelStatus: insights.mlAvailability.available
        ? `${insights.mlAvailability.status}:${insights.mlAvailability.modelVersion}:${insights.mlAvailability.accuracy}`
        : insights.mlAvailability.status,
      needsLiveMetrics: status !== 'live',
    },
  };
}

function createDefaultMemory(now = new Date().toISOString()): PerformanceMemory {
  return {
    updatedAt: now,
    lastRefreshAt: null,
    lastLiveSyncAt: null,
    lastRefreshStatus: 'fallback',
    entries: [],
  };
}

async function readPerformanceMemory(): Promise<PerformanceMemory> {
  try {
    const raw = await readFile(PERFORMANCE_MEMORY_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PerformanceMemory>;

    return {
      updatedAt: parsed.updatedAt ?? new Date().toISOString(),
      lastRefreshAt: parsed.lastRefreshAt ?? null,
      lastLiveSyncAt: parsed.lastLiveSyncAt ?? null,
      lastRefreshStatus: parsed.lastRefreshStatus ?? 'fallback',
      entries: Array.isArray(parsed.entries)
        ? parsed.entries.map(normalizePerformanceEntry).filter(Boolean) as PerformanceMemoryEntry[]
        : [],
    };
  } catch {
    return createDefaultMemory();
  }
}

async function writePerformanceMemory(memory: PerformanceMemory): Promise<void> {
  await mkdir(dirname(PERFORMANCE_MEMORY_PATH), { recursive: true });
  await writeFile(PERFORMANCE_MEMORY_PATH, JSON.stringify(memory, null, 2), 'utf-8');
}

function normalizePerformanceEntry(
  entry: Partial<PerformanceMemoryEntry> | null | undefined,
): PerformanceMemoryEntry | null {
  if (!entry?.topic || !entry?.style) return null;

  return {
    id: entry.id ?? randomUUID(),
    topic: entry.topic,
    style: entry.style,
    createdAt: entry.createdAt ?? new Date().toISOString(),
    source: entry.source,
    text: entry.text,
    metrics: {
      impressions: entry.metrics?.impressions ?? 0,
      likes: entry.metrics?.likes ?? 0,
      shares: entry.metrics?.shares ?? 0,
      replies: entry.metrics?.replies ?? 0,
    },
  };
}

export function buildPerformanceEntriesFromPostedTweets(
  entries: PostedTweetLogEntry[],
): PerformanceMemoryEntry[] {
  return sortEntriesNewestFirst(
    entries
      .map((entry) =>
        normalizePerformanceEntry({
          id: entry.id,
          topic: entry.topic,
          style: entry.style,
          source: entry.source,
          text: entry.text,
          createdAt: entry.postedAt,
          metrics: {
            impressions: 0,
            likes: 0,
            shares: 0,
            replies: 0,
          },
        }),
      )
      .filter(Boolean) as PerformanceMemoryEntry[],
  );
}

async function loadFallbackEntries(maxEntries: number): Promise<PerformanceMemoryEntry[]> {
  try {
    const raw = await readFile(POSTED_TWEETS_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as PostedTweetLogEntry[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return buildPerformanceEntriesFromPostedTweets(parsed).slice(0, maxEntries);
    }
  } catch {
    // fall through to engagement log fallback
  }

  try {
    const raw = await readFile(ENGAGEMENT_LOG_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as EngagementLogEntry[];
    if (!Array.isArray(parsed)) return [];

    return sortEntriesNewestFirst(
      parsed
        .map((entry) =>
          normalizePerformanceEntry({
            id: entry.id,
            topic: entry.topic,
            style: entry.style,
            source: entry.source,
            text: entry.text,
            createdAt: entry.createdAt ?? entry.postedAt,
            metrics: {
              impressions: entry.impressions ?? 0,
              likes: entry.likes ?? 0,
              shares: entry.shares ?? entry.retweets ?? 0,
              replies: entry.replies ?? entry.comments ?? 0,
            },
          }),
        )
        .filter(Boolean) as PerformanceMemoryEntry[],
    ).slice(0, maxEntries);
  } catch {
    return [];
  }
}

export async function refreshPerformanceMemory(
  options: RefreshPerformanceMemoryOptions = {},
): Promise<RefreshPerformanceMemoryResult> {
  const now = options.now ?? new Date().toISOString();
  const maxEntries = options.maxEntries ?? 100;
  const memory = await readPerformanceMemory();

  let fallbackReason: string | undefined;
  let usedLiveMetrics = false;
  let nextEntries = [...memory.entries];

  if (options.fetchLiveMetrics) {
    try {
      const liveEntries = await options.fetchLiveMetrics();
      const normalizedLiveEntries = Array.isArray(liveEntries)
        ? liveEntries.map(normalizePerformanceEntry).filter(Boolean) as PerformanceMemoryEntry[]
        : [];

      if (normalizedLiveEntries.length > 0) {
        nextEntries = normalizedLiveEntries;
        usedLiveMetrics = true;
      } else {
        fallbackReason = 'live metrics unavailable';
        nextEntries = await loadFallbackEntries(maxEntries);
      }
    } catch (err) {
      fallbackReason = (err as Error).message || 'live metrics unavailable';
      nextEntries = await loadFallbackEntries(maxEntries);
    }
  } else {
    fallbackReason = 'live metrics unavailable';
    nextEntries = await loadFallbackEntries(maxEntries);
  }

  if (!usedLiveMetrics && nextEntries.length === 0) {
    nextEntries = await loadFallbackEntries(maxEntries);
  }

  const mergedEntries = dedupeEntries(nextEntries).slice(0, maxEntries);
  const nextMemory: PerformanceMemory = {
    updatedAt: now,
    lastRefreshAt: now,
    lastLiveSyncAt: usedLiveMetrics ? now : memory.lastLiveSyncAt ?? null,
    lastRefreshStatus: usedLiveMetrics ? 'live' : 'fallback',
    entries: mergedEntries,
  };

  await writePerformanceMemory(nextMemory);

  return {
    memory: nextMemory,
    insights: buildLearningInsights(nextMemory),
    usedLiveMetrics,
    fallbackReason,
  };
}
