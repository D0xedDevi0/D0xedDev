/**
 * Social Engine — Metrics Sync
 *
 * Read-only engagement metric reconciliation for posted-tweets.json.
 *
 * This module intentionally has no live posting, provider generation, signing, or
 * trading side effects. Callers inject the read-only metrics fetcher and optional
 * A/B result recorder so tests can prove behavior without touching X/Twitter.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ContentStyle } from "./content-generator.js";
import { recordVariantResult as defaultRecordVariantResult } from "./ab-testing.js";
import type { PerformanceMemoryEntry, PerformanceMetrics } from "./social-learning.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_POSTED_TWEETS_PATH = resolve(__dirname, "../data/posted-tweets.json");

export interface TweetMetricSnapshot extends PerformanceMetrics {
  tweetId: string;
}

export interface ABTestReceipt {
  testId: string;
  variantId: string;
  variant: "A" | "B";
  resultRecordedAt?: string;
}

export interface PostedTweetMetricsSyncEntry {
  id: string;
  text?: string;
  topic?: string;
  style?: ContentStyle;
  source?: string;
  postedAt?: string;
  dryRun?: boolean;
  platformPostIds?: Record<string, string>;
  metrics?: Partial<PerformanceMetrics>;
  metricsSyncedAt?: string;
  abTest?: ABTestReceipt;
  [key: string]: unknown;
}

export interface ABVariantResultToRecord {
  testId: string;
  variantId: string;
  variant: "A" | "B";
  engagement: { likes: number; shares: number; comments: number };
}

export interface PostedTweetMetricsSyncResult {
  postedTweets: PostedTweetMetricsSyncEntry[];
  performanceEntries: PerformanceMemoryEntry[];
  abVariantResults: ABVariantResultToRecord[];
  matchedMetricCount: number;
  updatedPostCount: number;
}

export interface BuildPostedTweetMetricsSyncOptions {
  now?: string;
}

export interface SyncPostedTweetMetricsOptions extends BuildPostedTweetMetricsSyncOptions {
  postedTweetsPath?: string;
  fetchLiveMetrics: () => Promise<TweetMetricSnapshot[]>;
  recordVariantResult?: (
    testId: string,
    variantId: string,
    variant: "A" | "B",
    engagement: { likes: number; shares: number; comments: number },
  ) => void;
}

function normalizeNumber(value: unknown): number {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
}

function normalizeMetrics(metrics: Partial<PerformanceMetrics>): PerformanceMetrics {
  return {
    impressions: normalizeNumber(metrics.impressions),
    likes: normalizeNumber(metrics.likes),
    shares: normalizeNumber(metrics.shares),
    replies: normalizeNumber(metrics.replies),
  };
}

function hasNonZeroMetrics(metrics: Partial<PerformanceMetrics> | undefined): boolean {
  if (!metrics) return false;
  const normalized = normalizeMetrics(metrics);
  return (
    normalized.impressions > 0 ||
    normalized.likes > 0 ||
    normalized.shares > 0 ||
    normalized.replies > 0
  );
}

function clonePostedTweet(entry: PostedTweetMetricsSyncEntry): PostedTweetMetricsSyncEntry {
  return {
    ...entry,
    platformPostIds: entry.platformPostIds ? { ...entry.platformPostIds } : undefined,
    metrics: entry.metrics ? { ...entry.metrics } : undefined,
    abTest: entry.abTest ? { ...entry.abTest } : undefined,
  };
}

function metricLookupKeys(entry: PostedTweetMetricsSyncEntry): string[] {
  return [entry.id, entry.platformPostIds?.twitter]
    .filter((candidate): candidate is string => Boolean(candidate));
}

function findMetricForPost(
  entry: PostedTweetMetricsSyncEntry,
  metricsByTweetId: Map<string, PerformanceMetrics>,
): PerformanceMetrics | undefined {
  for (const key of metricLookupKeys(entry)) {
    const metric = metricsByTweetId.get(key);
    if (metric) return metric;
  }
  return undefined;
}

function toPerformanceEntry(
  entry: PostedTweetMetricsSyncEntry,
): PerformanceMemoryEntry | null {
  if (!entry.topic || !entry.style || entry.dryRun || !hasNonZeroMetrics(entry.metrics)) {
    return null;
  }

  return {
    id: entry.id,
    topic: entry.topic,
    style: entry.style,
    createdAt: entry.postedAt ?? entry.metricsSyncedAt ?? new Date().toISOString(),
    source: entry.source,
    text: entry.text,
    metrics: normalizeMetrics(entry.metrics ?? {}),
  };
}

function toABVariantResult(entry: PostedTweetMetricsSyncEntry): ABVariantResultToRecord | null {
  if (!entry.abTest || entry.abTest.resultRecordedAt || !hasNonZeroMetrics(entry.metrics)) {
    return null;
  }

  return {
    testId: entry.abTest.testId,
    variantId: entry.abTest.variantId,
    variant: entry.abTest.variant,
    engagement: {
      likes: normalizeNumber(entry.metrics?.likes),
      shares: normalizeNumber(entry.metrics?.shares),
      comments: normalizeNumber(entry.metrics?.replies),
    },
  };
}

export function buildPostedTweetMetricsSync(
  postedTweets: PostedTweetMetricsSyncEntry[],
  metricSnapshots: TweetMetricSnapshot[],
  options: BuildPostedTweetMetricsSyncOptions = {},
): PostedTweetMetricsSyncResult {
  const now = options.now ?? new Date().toISOString();
  const metricsByTweetId = new Map<string, PerformanceMetrics>();
  for (const snapshot of metricSnapshots) {
    if (!snapshot.tweetId) continue;
    metricsByTweetId.set(snapshot.tweetId, normalizeMetrics(snapshot));
  }

  let matchedMetricCount = 0;
  let updatedPostCount = 0;
  const abVariantResults: ABVariantResultToRecord[] = [];

  const matchedIndexes = new Set<number>();
  const updatedTweets = postedTweets.map((entry, index) => {
    const next = clonePostedTweet(entry);
    if (next.dryRun) return next;

    const metrics = findMetricForPost(next, metricsByTweetId);
    if (!metrics) return next;

    matchedIndexes.add(index);
    matchedMetricCount++;
    next.metrics = metrics;
    next.metricsSyncedAt = now;
    updatedPostCount++;

    const abResult = toABVariantResult(next);
    if (abResult) {
      abVariantResults.push(abResult);
      next.abTest = {
        ...next.abTest!,
        resultRecordedAt: now,
      };
    }

    return next;
  });

  const performanceEntries = updatedTweets
    .filter((_, index) => matchedIndexes.has(index))
    .map(toPerformanceEntry)
    .filter((entry): entry is PerformanceMemoryEntry => Boolean(entry));

  return {
    postedTweets: updatedTweets,
    performanceEntries,
    abVariantResults,
    matchedMetricCount,
    updatedPostCount,
  };
}

async function readPostedTweets(path: string): Promise<PostedTweetMetricsSyncEntry[]> {
  try {
    const raw = await readFile(path, "utf-8");
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed as PostedTweetMetricsSyncEntry[] : [];
  } catch {
    return [];
  }
}

async function writePostedTweets(path: string, entries: PostedTweetMetricsSyncEntry[]): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(entries, null, 2), "utf-8");
}

export async function syncPostedTweetMetrics(
  options: SyncPostedTweetMetricsOptions,
): Promise<PostedTweetMetricsSyncResult> {
  const postedTweetsPath = options.postedTweetsPath ?? DEFAULT_POSTED_TWEETS_PATH;
  const postedTweets = await readPostedTweets(postedTweetsPath);
  const metricSnapshots = await options.fetchLiveMetrics();
  const result = buildPostedTweetMetricsSync(postedTweets, metricSnapshots, {
    now: options.now,
  });

  if (result.updatedPostCount > 0) {
    await writePostedTweets(postedTweetsPath, result.postedTweets);
  }

  const recorder = options.recordVariantResult ?? defaultRecordVariantResult;
  for (const abResult of result.abVariantResults) {
    recorder(abResult.testId, abResult.variantId, abResult.variant, abResult.engagement);
  }

  return result;
}
