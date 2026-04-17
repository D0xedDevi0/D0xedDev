/**
 * Social Engine — A/B Testing Framework
 *
 * Lightweight A/B testing for content variants in D0xedDev's social engine.
 * Supports split-ratio selection, engagement tracking, and summary reporting.
 *
 * Exports:
 *   selectVariant(textA, textB, style) → ContentVariant
 *   recordVariantResult(variantId, engagement) → void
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

/** Aggregated summary of A/B test results. */
export interface ABTestSummary {
  /** Total number of tests recorded. */
  totalTests: number;
  /** Number of tests where variant A had higher engagement. */
  variantAWins: number;
  /** Number of tests where variant B had higher engagement. */
  variantBWins: number;
  /** Average engagement score per variant. */
  averageEngagement: { A: number; B: number };
}

// ─── Internal types & helpers ─────────────────────────────────────────────────

interface VariantRecord {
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
): ContentVariant {
  const ratio = parseFloat(process.env.SOCIAL_AB_TEST_RATIO ?? '0.5');
  const splitRatio = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0.5;
  const isA = Math.random() < splitRatio;

  return {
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
 * @param variantId   The variant's unique ID from `selectVariant()`.
 * @param engagement  Engagement metrics for this variant.
 */
export function recordVariantResult(
  variantId: string,
  engagement: { likes: number; shares: number; comments: number },
): void {
  // Fire-and-forget — we don't want to block the caller
  void (async () => {
    try {
      const records = await readResults();
      // Determine variant letter from existing records or default to unknown
      const existingVariant = records.find((r) => r.variantId === variantId);
      records.push({
        variantId,
        variant: existingVariant?.variant ?? 'A',
        engagement,
        recordedAt: new Date().toISOString(),
      });
      await writeResults(records);
    } catch (err) {
      console.log(JSON.stringify({
        event: 'ab_test_record_error',
        variantId,
        error: err instanceof Error ? err.message : String(err),
        timestamp: new Date().toISOString(),
      }));
    }
  })();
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
    averageEngagement: { A: 0, B: 0 },
  };

  if (records.length === 0) return summary;

  // Group by variant
  const aRecords = records.filter((r) => r.variant === 'A');
  const bRecords = records.filter((r) => r.variant === 'B');

  const engagementScore = (e: VariantRecord['engagement']) =>
    e.likes + e.shares * 2 + e.comments * 3;

  const totalA = aRecords.reduce((sum, r) => sum + engagementScore(r.engagement), 0);
  const totalB = bRecords.reduce((sum, r) => sum + engagementScore(r.engagement), 0);

  summary.averageEngagement.A = aRecords.length > 0 ? totalA / aRecords.length : 0;
  summary.averageEngagement.B = bRecords.length > 0 ? totalB / bRecords.length : 0;

  // Compute wins by comparing paired results (if unpaired, skip)
  // Simple heuristic: whichever variant has higher average engagement wins
  if (summary.averageEngagement.A > summary.averageEngagement.B) {
    summary.variantAWins = aRecords.length;
    summary.variantBWins = 0;
  } else if (summary.averageEngagement.B > summary.averageEngagement.A) {
    summary.variantAWins = 0;
    summary.variantBWins = bRecords.length;
  } else {
    // Tie
    summary.variantAWins = aRecords.length;
    summary.variantBWins = bRecords.length;
  }

  return summary;
}
