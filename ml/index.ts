/**
 * ml/index.ts
 * -----------
 * Public TypeScript API for the D0XEDDEV ML scam-classifier.
 *
 * Usage (from within the trading engine or anywhere in the repo):
 *
 *   import { predictScamScore } from '@/ml';
 *
 *   const result = await predictScamScore({
 *     deployer_age: 90,
 *     initial_liquidity_eth: 0.5,
 *     holder_count: 120,
 *     top10_concentration: 45,
 *     has_mint_function: 0,
 *     has_proxy: 0,
 *     social_score: 60,
 *     name_similarity_score: 10,
 *   });
 *   // → { score: 0.12, confidence: 0.88, factors: ['low deployer_age risk', ...] }
 *
 * If the saved model file is absent the function returns a neutral prediction
 * (score = 0.5, confidence = 0) so callers can degrade gracefully.
 */

import fs from "fs";
import path from "path";

// ── Types ──────────────────────────────────────────────────────────────────────

export interface TokenFeatures {
  deployer_age: number;
  initial_liquidity_eth: number;
  holder_count: number;
  top10_concentration: number;
  has_mint_function: number;
  has_proxy: number;
  social_score: number;
  name_similarity_score: number;
}

export interface ScamPrediction {
  /** Probability that the token is a scam (0 = safe, 1 = scam) */
  score: number;
  /** Confidence of the prediction (distance from the 0.5 decision boundary) */
  confidence: number;
  /** Human-readable list of the most influential factors */
  factors: string[];
}

interface LogRegModel {
  weights: number[];
  bias: number;
  scaler: { min: number[]; range: number[] };
  featureColumns: string[];
  trainedAt: string;
}

// ── Model path ─────────────────────────────────────────────────────────────────

const MODEL_FILE = path.resolve(
  __dirname,
  "../models/scam-classifier-v1.json",
);

// ── Feature column order (must match train-model.ts) ──────────────────────────

const FEATURE_COLUMNS: (keyof TokenFeatures)[] = [
  "deployer_age",
  "initial_liquidity_eth",
  "holder_count",
  "top10_concentration",
  "has_mint_function",
  "has_proxy",
  "social_score",
  "name_similarity_score",
];

// ── Helpers ────────────────────────────────────────────────────────────────────

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

function loadModel(): LogRegModel | null {
  try {
    if (!fs.existsSync(MODEL_FILE)) return null;
    return JSON.parse(fs.readFileSync(MODEL_FILE, "utf-8")) as LogRegModel;
  } catch {
    return null;
  }
}

/** Human-readable description of why a feature contributed to the score. */
function describeFeature(
  col: keyof TokenFeatures,
  rawValue: number,
  weight: number,
): string | null {
  const impact = Math.abs(weight);
  if (impact < 0.01) return null; // negligible

  const direction = weight > 0 ? "↑ scam risk" : "↓ scam risk";
  const label = col.replace(/_/g, " ");

  switch (col) {
    case "deployer_age":
      return rawValue < 30
        ? `young deployer wallet (${rawValue}d) ${direction}`
        : null;
    case "initial_liquidity_eth":
      return rawValue < 0.1
        ? `very low liquidity (${rawValue.toFixed(3)} ETH) ${direction}`
        : null;
    case "holder_count":
      return rawValue < 50
        ? `few holders (${rawValue}) ${direction}`
        : null;
    case "top10_concentration":
      return rawValue > 60
        ? `high concentration (${rawValue.toFixed(0)}%) ${direction}`
        : null;
    case "has_mint_function":
      return rawValue === 1 ? `has mint function ${direction}` : null;
    case "has_proxy":
      return rawValue === 1 ? `has proxy pattern ${direction}` : null;
    case "social_score":
      return rawValue < 20
        ? `low social presence (${rawValue}) ${direction}`
        : null;
    case "name_similarity_score":
      return rawValue > 50
        ? `name similar to known scams (${rawValue.toFixed(0)}) ${direction}`
        : null;
    default:
      return `${label} ${direction}`;
  }
}

// ── Public API ─────────────────────────────────────────────────────────────────

/**
 * Predict the scam probability for a token given its on-chain features.
 *
 * Returns a neutral prediction (score = 0.5, confidence = 0, factors = [])
 * when the model file is absent so the caller can degrade gracefully.
 */
export async function predictScamScore(
  features: TokenFeatures,
): Promise<ScamPrediction> {
  const model = loadModel();

  if (!model) {
    return { score: 0.5, confidence: 0, factors: [] };
  }

  const featureCols =
    (model.featureColumns as (keyof TokenFeatures)[]) ?? FEATURE_COLUMNS;

  // Build & normalise feature vector
  const raw: number[] = featureCols.map(
    (col) => (features as unknown as Record<string, number>)[col as string] ?? 0,
  );
  const scaled: number[] = raw.map(
    (v, j) => (v - model.scaler.min[j]) / model.scaler.range[j],
  );

  // Linear combination
  const z =
    model.weights.reduce((sum, w, j) => sum + w * scaled[j], 0) + model.bias;
  const score = sigmoid(z);
  const confidence = Math.abs(score - 0.5) * 2; // 0 = boundary, 1 = certain

  // Build factor list (top contributing features)
  const contributions = featureCols.map((col, j) => ({
    col,
    rawValue: raw[j],
    weight: model.weights[j] * scaled[j],
  }));
  contributions.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));

  const factors: string[] = contributions
    .slice(0, 5)
    .map((c) => describeFeature(c.col, c.rawValue, c.weight))
    .filter((f): f is string => f !== null);

  return { score, confidence, factors };
}
