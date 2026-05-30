/**
 * Social Engine — A/B Testing Framework
 *
 * Lightweight A/B testing for content variants in D0xedDev's social engine.
 * Supports split-ratio selection, paired test IDs, engagement tracking,
 * and summary reporting.
 *
 * Exports:
 *   selectVariant(textA, textB, style, options?) → ContentVariant
 *   recordVariantResult(testId, variantId, variant, engagement) → void
 *   getABTestSummary() → Promise<ABTestSummary>
 */

import { randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ContentStyle } from './content-generator.js';

// ─── Types ────────────────────────────────────────────────────────────────────

/** A single content variant in an A/B test. */
export interface ContentVariant {
  /** Shared identifier for the A/B experiment pair. */
  testId: string;
  /** Unique identifier for this variant instance. */
  id: string;
  /** The content text. */
  text: string;
  /** The content style used to generate this variant. */
  style: ContentStyle;
  /** Whether this is the A or B variant. */
  variant: 'A' | 'B';
  /** Optional metadata for downstream consumers. */
  metadata?: Record<string, unknown>;
}

/** Configuration for A/B test split behavior. */
export interface ABTestConfig {
  /** Whether A/B testing is enabled. */
  enabled: boolean;
  /** Ratio of traffic sent to variant A (0–1). Default 0.5. */
  splitRatio: number;
}

export interface SelectVariantOptions {
  /** Existing shared test id, useful when generating/logging both variants elsewhere. */
  testId?: string;
  /** Deterministic random source for tests. Defaults to Math.random. */
  random?: () => number;
}

/** Aggregated summary of A/B test results. */
export interface ABTestSummary {
  /** Total number of recorded variant result rows. */
  totalTests: number;
  /** Number of paired tests where variant A had higher engagement. */
  variantAWins: number;
  /** Number of paired tests where variant B had higher engagement. */
  variantBWins: number;
  /** Number of test ids that have both A and B results. */
  pairedTests: number;
  /** Average engagement score per variant. */
  averageEngagement: { A: number; B: number };
}

// ─── Internal types & helpers ─────────────────────────────────────────────────

interface VariantRecord {
  testId?: string;
  variantId: string;
  variant: 'A' | 'B';
  engagement: { likes: number; shares: number; comments: number };
  recordedAt: string;
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const RESULTS_PATH = resolve(__dirname, '..', 'data', 'ab-results.json');

/**
 * Read the ab-results.json file, returning an empty array on any error.
 */
async function readResults(): Promise<VariantRecord[]> {
  try {
    const raw = await readFile(RESULTS_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Write records to ab-results.json, creating the directory if needed.
 */
async function writeResults(records: VariantRecord[]): Promise<void> {
  await mkdir(dirname(RESULTS_PATH), { recursive: true });
  await writeFile(RESULTS_PATH, JSON.stringify(records, null, 2), 'utf-8');
}

function scoreEngagement(e: VariantRecord['engagement']): number {
  return e.likes + e.shares * 2 + e.comments * 3;
}

// ─── Exports ──────────────────────────────────────────────────────────────────

/**
 * Select a content variant for an A/B test based on the configured split ratio.
 * Uses the `SOCIAL_AB_TEST_RATIO` environment variable (default 0.5).
 *
 * @param textA  Text for variant A.
 * @param textB  Text for variant B.
 * @param style  The content style both variants share.
 * @returns      The selected `ContentVariant`.
 */
export function selectVariant(
  textA: string,
  textB: string,
  style: ContentStyle,
  options: SelectVariantOptions = {},
): ContentVariant {
  const ratio = parseFloat(process.env.SOCIAL_AB_TEST_RATIO ?? '0.5');
  const splitRatio = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0.5;
  const rand = options.random ?? Math.random;
  const isA = rand() < splitRatio;
  const testId = options.testId ?? randomUUID();

  return {
    testId,
    id: randomUUID(),
    text: isA ? textA : textB,
    style,
    variant: isA ? 'A' : 'B',
  };
}

/**
 * Record the engagement result for a variant. Appends to ab-results.json
 * in a fire-and-forget fashion — errors are logged but never thrown.
 *
 * Writes are serialized through a module-level queue so concurrent calls do
 * not race on the read-modify-write cycle and drop records.
 *
 * @param testId      Shared identifier for the A/B experiment pair.
 * @param variantId   The variant's unique ID from `selectVariant()`.
 * @param variant     Which variant this result is for ('A' or 'B').
 * @param engagement  Engagement metrics for this variant.
 */
let resultWriteQueue: Promise<void> = Promise.resolve();

export function recordVariantResult(
  testId: string,
  variantId: string,
  variant: 'A' | 'B',
  engagement: { likes: number; shares: number; comments: number },
): void {
  // Fire-and-forget — we don't want to block the caller
  resultWriteQueue = resultWriteQueue
    .then(async () => {
      try {
        const records = await readResults();
        records.push({
          testId,
          variantId,
          variant,
          engagement,
          recordedAt: new Date().toISOString(),
        });
        await writeResults(records);
      } catch (err) {
        console.log(JSON.stringify({
          event: 'ab_test_record_error',
          testId,
          variantId,
          error: err instanceof Error ? err.message : String(err),
          timestamp: new Date().toISOString(),
        }));
      }
    })
    .catch(() => undefined);
}

/**
 * Compute an aggregated summary of all A/B test results from disk.
 *
 * @returns An `ABTestSummary` with win rates and average engagement.
 */
export async function getABTestSummary(): Promise<ABTestSummary> {
  const records = await readResults();

  const summary: ABTestSummary = {
    totalTests: records.length,
    variantAWins: 0,
    variantBWins: 0,
    pairedTests: 0,
    averageEngagement: { A: 0, B: 0 },
  };

  if (records.length === 0) return summary;

  const aRecords = records.filter((r) => r.variant === 'A');
  const bRecords = records.filter((r) => r.variant === 'B');
  const totalA = aRecords.reduce((sum, r) => sum + scoreEngagement(r.engagement), 0);
  const totalB = bRecords.reduce((sum, r) => sum + scoreEngagement(r.engagement), 0);

  summary.averageEngagement.A = aRecords.length > 0 ? totalA / aRecords.length : 0;
  summary.averageEngagement.B = bRecords.length > 0 ? totalB / bRecords.length : 0;

  const byTest = new Map<string, { A?: VariantRecord; B?: VariantRecord }>();
  for (const record of records) {
    if (!record.testId) continue;
    const current = byTest.get(record.testId) ?? {};
    const previous = current[record.variant];
    if (!previous || scoreEngagement(record.engagement) > scoreEngagement(previous.engagement)) {
      current[record.variant] = record;
    }
    byTest.set(record.testId, current);
  }

  for (const pair of byTest.values()) {
    if (!pair.A || !pair.B) continue;
    summary.pairedTests++;
    const aScore = scoreEngagement(pair.A.engagement);
    const bScore = scoreEngagement(pair.B.engagement);
    if (aScore > bScore) summary.variantAWins++;
    if (bScore > aScore) summary.variantBWins++;
  }

  return summary;
}
