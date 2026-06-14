#!/usr/bin/env tsx
import { parseArgs } from 'node:util';
import type { ReplyQueueFile } from '../../../app/api/admin/social/queue-model.js';
import {
  buildGlobalAlphaReviewQueueItems,
  scoutGlobalAlphaCandidates,
  upsertGlobalAlphaReviewQueueItems,
  type GlobalAlphaCandidateFetcher,
} from './global-alpha-ingestion.js';
import { searchRecentTweetsByHandle } from './twitter-client.js';
import { loadWatchlistConfig, type WatchlistConfig } from './watchlist.js';

export interface GlobalAlphaScoutRuntime {
  loadWatchlistConfig: () => Promise<WatchlistConfig>;
  readReplyQueue: (path: string) => Promise<ReplyQueueFile>;
  writeReplyQueue: (path: string, queue: ReplyQueueFile) => Promise<void>;
  summarizeReplyQueue: (queue: ReplyQueueFile) => ReplyQueueSummary;
  resolveReplyQueuePath: () => string;
  fetchCandidatesForHandle: GlobalAlphaCandidateFetcher;
}

export interface ReplyQueueSummary {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  unsafe: number;
  regenerated: number;
  posted: number;
  receipts: number;
}

async function loadQueueModel() {
  return import('../../../app/api/admin/social/queue-model.js');
}

export interface RunGlobalAlphaScoutOptions {
  runtime?: GlobalAlphaScoutRuntime;
  queuePath?: string;
  maxTweetsPerHandle?: number;
  maxItems?: number;
  dryRun?: boolean;
  now?: string;
}

export interface GlobalAlphaScoutRunResult {
  mode: 'read-only';
  dryRun: boolean;
  queuePath: string;
  fetchedCandidates: number;
  actionableItems: number;
  queueBefore: ReplyQueueSummary;
  queueAfter: ReplyQueueSummary;
  itemIds: string[];
  summary: string;
}

export const defaultGlobalAlphaScoutRuntime: GlobalAlphaScoutRuntime = {
  loadWatchlistConfig,
  readReplyQueue: async (path) => (await loadQueueModel()).readReplyQueue(path),
  writeReplyQueue: async (path, queue) =>
    (await loadQueueModel()).writeReplyQueue(path, queue),
  summarizeReplyQueue: (queue) => {
    const counts = queue.items.reduce<Record<string, number>>((acc, item) => {
      acc[item.status] = (acc[item.status] ?? 0) + 1;
      return acc;
    }, {});
    return {
      total: queue.items.length,
      pending: counts.pending ?? 0,
      approved: counts.approved ?? 0,
      rejected: counts.rejected ?? 0,
      unsafe: counts.unsafe ?? 0,
      regenerated: counts.regenerated ?? 0,
      posted: counts.posted ?? 0,
      receipts: queue.receipts.length,
    };
  },
  resolveReplyQueuePath: () => {
    throw new Error('resolveReplyQueuePath must be loaded before running the default runtime');
  },
  fetchCandidatesForHandle: (handle, input) =>
    searchRecentTweetsByHandle(handle, input.maxTweetsPerHandle),
};

async function resolveDefaultRuntime(): Promise<GlobalAlphaScoutRuntime> {
  const queueModel = await loadQueueModel();
  return {
    ...defaultGlobalAlphaScoutRuntime,
    readReplyQueue: queueModel.readReplyQueue,
    writeReplyQueue: queueModel.writeReplyQueue,
    summarizeReplyQueue: queueModel.summarizeReplyQueue,
    resolveReplyQueuePath: () => queueModel.resolveReplyQueuePath(),
  };
}

function parsePositiveInt(value: unknown, fallback: number): number {
  if (typeof value !== 'string' && typeof value !== 'number') return fallback;
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function buildScoutSummary(result: Omit<GlobalAlphaScoutRunResult, 'summary'>): string {
  return [
    'GLOBAL ALPHA SCOUT RUNNER',
    'mode: read-only candidate fetch + review-queue upsert; no public X write is performed here.',
    `queue path: ${result.queuePath}`,
    `queue write: ${result.dryRun ? 'dry-run (not persisted)' : 'persisted'}`,
    'public writes: none',
    `fetched candidates: ${result.fetchedCandidates}`,
    `actionable review items: ${result.actionableItems}`,
    `pending before: ${result.queueBefore.pending}`,
    `pending after: ${result.queueAfter.pending}`,
    result.itemIds.length > 0 ? `item ids: ${result.itemIds.join(', ')}` : 'item ids: none',
  ].join('\n');
}

export async function runGlobalAlphaScout(
  options: RunGlobalAlphaScoutOptions = {},
): Promise<GlobalAlphaScoutRunResult> {
  const runtime = options.runtime ?? (await resolveDefaultRuntime());
  const queuePath = options.queuePath ?? runtime.resolveReplyQueuePath();
  const maxTweetsPerHandle = options.maxTweetsPerHandle ?? 5;
  const maxItems = options.maxItems ?? 5;
  const dryRun = options.dryRun ?? false;
  const now = options.now ?? new Date().toISOString();

  const watchlist = await runtime.loadWatchlistConfig();
  const queueBeforeFile = await runtime.readReplyQueue(queuePath);
  const candidates = await scoutGlobalAlphaCandidates(
    watchlist,
    runtime.fetchCandidatesForHandle,
    { maxTweetsPerHandle },
  );
  const items = buildGlobalAlphaReviewQueueItems(candidates, {
    watchlist,
    maxItems,
    now,
  });
  const queueAfterFile = upsertGlobalAlphaReviewQueueItems(queueBeforeFile, items);

  if (!dryRun) {
    await runtime.writeReplyQueue(queuePath, queueAfterFile);
  }

  const withoutSummary = {
    mode: 'read-only' as const,
    dryRun,
    queuePath,
    fetchedCandidates: candidates.length,
    actionableItems: items.length,
    queueBefore: runtime.summarizeReplyQueue(queueBeforeFile),
    queueAfter: runtime.summarizeReplyQueue(queueAfterFile),
    itemIds: items.map((item) => item.id),
  };

  return {
    ...withoutSummary,
    summary: buildScoutSummary(withoutSummary),
  };
}

export async function runCli(): Promise<void> {
  const { values } = parseArgs({
    options: {
      'dry-run': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
      'max-items': { type: 'string' },
      'max-tweets-per-handle': { type: 'string' },
      'queue-path': { type: 'string' },
    },
  });

  const result = await runGlobalAlphaScout({
    dryRun: values['dry-run'],
    queuePath: values['queue-path'],
    maxItems: parsePositiveInt(values['max-items'], 5),
    maxTweetsPerHandle: parsePositiveInt(values['max-tweets-per-handle'], 5),
  });

  if (values.json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  console.log(result.summary);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runCli().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
