/**
 * prepare-training-data.ts
 * ------------------------
 * Reads closed positions from the trading engine and scam patterns from the
 * scam detector, then transforms both datasets into labeled training samples.
 *
 * Output: ml/data/training-samples.json
 *
 * Usage:
 *   npx ts-node ml/scripts/prepare-training-data.ts
 *   node --loader ts-node/esm ml/scripts/prepare-training-data.ts
 */

import fs from "fs";
import path from "path";

// ── Feature schema ─────────────────────────────────────────────────────────────

export interface TokenFeatures {
  deployer_age: number;           // days since deployer wallet was first seen
  initial_liquidity_eth: number;  // ETH in liquidity pool at launch
  holder_count: number;           // total unique holders
  top10_concentration: number;    // % held by top-10 wallets (0–100)
  has_mint_function: number;      // 1 if contract can mint tokens
  has_proxy: number;              // 1 if contract uses a proxy pattern
  social_score: number;           // social presence score (0–100)
  name_similarity_score: number;  // name similarity to known scam tokens (0–100)
}

export interface TrainingSample extends TokenFeatures {
  is_scam: number; // 1 = scam, 0 = legit
  source: string;  // 'trading-engine' | 'scam-detector'
}

// ── File paths ─────────────────────────────────────────────────────────────────

const REPO_ROOT = path.resolve(__dirname, "../..");

const POSITIONS_FILE = path.join(
  REPO_ROOT,
  "skills/trading-engine/data/positions.json",
);
const SCAM_PATTERNS_FILE = path.join(
  REPO_ROOT,
  "skills/scam-detector/data/known-scam-patterns.json",
);
const OUTPUT_FILE = path.join(REPO_ROOT, "ml/data/training-samples.json");

// ── Helpers ────────────────────────────────────────────────────────────────────

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    return JSON.parse(raw) as T;
  } catch {
    console.warn(`[prepare] Could not read ${filePath} — using fallback.`);
    return fallback;
  }
}

/** Clip a number to [min, max] */
function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

// ── Positions → samples ────────────────────────────────────────────────────────

interface Position {
  tokenAddress?: string;
  exitReason?: string;
  pnlEth?: number;
  initialLiquidityEth?: number;
  holderCount?: number;
  top10Concentration?: number;
  hasMintFunction?: boolean;
  hasProxy?: boolean;
  socialScore?: number;
  nameSimilarityScore?: number;
  deployerAge?: number;
}

interface PositionsFile {
  closedPositions?: Position[];
}

function samplesFromPositions(raw: PositionsFile): TrainingSample[] {
  const closed = raw.closedPositions ?? [];
  return closed.map((p) => {
    const isScam =
      p.exitReason === "rug_detected" ||
      (typeof p.pnlEth === "number" &&
        typeof p.initialLiquidityEth === "number" &&
        p.initialLiquidityEth > 0 &&
        p.pnlEth / p.initialLiquidityEth < -0.3)
        ? 1
        : 0;

    return {
      deployer_age: clamp(p.deployerAge ?? 0, 0, 3650),
      initial_liquidity_eth: clamp(p.initialLiquidityEth ?? 0, 0, 1000),
      holder_count: clamp(p.holderCount ?? 0, 0, 100000),
      top10_concentration: clamp(p.top10Concentration ?? 50, 0, 100),
      has_mint_function: p.hasMintFunction ? 1 : 0,
      has_proxy: p.hasProxy ? 1 : 0,
      social_score: clamp(p.socialScore ?? 50, 0, 100),
      name_similarity_score: clamp(p.nameSimilarityScore ?? 0, 0, 100),
      is_scam: isScam,
      source: "trading-engine",
    };
  });
}

// ── Scam patterns → samples ────────────────────────────────────────────────────

interface TradeHistoryEntry {
  tokenAddress?: string;
  isScam?: boolean;
  deployerAge?: number;
  initialLiquidityEth?: number;
  holderCount?: number;
  top10Concentration?: number;
  hasMintFunction?: boolean;
  hasProxy?: boolean;
  socialScore?: number;
  nameSimilarityScore?: number;
}

interface ScamPatternsFile {
  tradeHistory?: TradeHistoryEntry[];
}

function samplesFromScamPatterns(raw: ScamPatternsFile): TrainingSample[] {
  const history = raw.tradeHistory ?? [];
  return history.map((entry) => ({
    deployer_age: clamp(entry.deployerAge ?? 0, 0, 3650),
    initial_liquidity_eth: clamp(entry.initialLiquidityEth ?? 0, 0, 1000),
    holder_count: clamp(entry.holderCount ?? 0, 0, 100000),
    top10_concentration: clamp(entry.top10Concentration ?? 50, 0, 100),
    has_mint_function: entry.hasMintFunction ? 1 : 0,
    has_proxy: entry.hasProxy ? 1 : 0,
    social_score: clamp(entry.socialScore ?? 50, 0, 100),
    name_similarity_score: clamp(entry.nameSimilarityScore ?? 0, 0, 100),
    is_scam: entry.isScam ? 1 : 0,
    source: "scam-detector",
  }));
}

// ── Main ───────────────────────────────────────────────────────────────────────

function main(): void {
  console.log("[prepare] Reading source data files…");

  const positions = readJsonFile<PositionsFile>(POSITIONS_FILE, {
    closedPositions: [],
  });
  const scamPatterns = readJsonFile<ScamPatternsFile>(SCAM_PATTERNS_FILE, {
    tradeHistory: [],
  });

  const tradingSamples = samplesFromPositions(positions);
  const detectorSamples = samplesFromScamPatterns(scamPatterns);

  const allSamples: TrainingSample[] = [...tradingSamples, ...detectorSamples];

  const scamCount = allSamples.filter((s) => s.is_scam === 1).length;
  const legitCount = allSamples.length - scamCount;

  console.log(`[prepare] Samples from trading engine:  ${tradingSamples.length}`);
  console.log(`[prepare] Samples from scam detector:   ${detectorSamples.length}`);
  console.log(`[prepare] Total samples:                ${allSamples.length}`);
  console.log(`[prepare] Scam: ${scamCount}, Legit: ${legitCount}`);

  const outputDir = path.dirname(OUTPUT_FILE);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(allSamples, null, 2));
  console.log(`[prepare] Saved ${allSamples.length} samples → ${OUTPUT_FILE}`);
}

main();
