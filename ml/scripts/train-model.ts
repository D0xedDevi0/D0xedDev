/**
 * train-model.ts
 * --------------
 * Loads training samples (from ml/data/training-samples.json), trains a
 * logistic-regression classifier from scratch (no external ML libraries),
 * and saves the model weights + metrics.
 *
 * Output:
 *   ml/models/scam-classifier-v1.json  — model weights
 *   ml/models/metrics.json             — accuracy, precision, recall, F1
 *
 * Usage:
 *   npx ts-node ml/scripts/train-model.ts
 */

import fs from "fs";
import path from "path";
import type { TrainingSample, TokenFeatures } from "./prepare-training-data";

// ── Paths ──────────────────────────────────────────────────────────────────────

const REPO_ROOT = path.resolve(__dirname, "../..");
const TRAINING_SAMPLES_FILE = path.join(REPO_ROOT, "ml/data/training-samples.json");
const MODEL_OUTPUT_FILE = path.join(REPO_ROOT, "ml/models/scam-classifier-v1.json");
const METRICS_OUTPUT_FILE = path.join(REPO_ROOT, "ml/models/metrics.json");

// ── Feature column order (must match ml/index.ts) ─────────────────────────────

export const FEATURE_COLUMNS: (keyof TokenFeatures)[] = [
  "deployer_age",
  "initial_liquidity_eth",
  "holder_count",
  "top10_concentration",
  "has_mint_function",
  "has_proxy",
  "social_score",
  "name_similarity_score",
];

// ── Logistic Regression (from scratch) ────────────────────────────────────────

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

/** Normalise a feature column in-place using min-max scaling. */
function computeScaler(
  X: number[][],
): { min: number[]; range: number[] } {
  const n = X[0].length;
  const min = new Array<number>(n).fill(Infinity);
  const max = new Array<number>(n).fill(-Infinity);

  for (const row of X) {
    for (let j = 0; j < n; j++) {
      if (row[j] < min[j]) min[j] = row[j];
      if (row[j] > max[j]) max[j] = row[j];
    }
  }

  const range = min.map((m, i) => {
    const r = max[i] - m;
    return r === 0 ? 1 : r; // avoid division by zero
  });

  return { min, range };
}

function applyScaler(
  X: number[][],
  scaler: { min: number[]; range: number[] },
): number[][] {
  return X.map((row) =>
    row.map((v, j) => (v - scaler.min[j]) / scaler.range[j]),
  );
}

interface LogRegModel {
  weights: number[];
  bias: number;
  scaler: { min: number[]; range: number[] };
  featureColumns: string[];
  trainedAt: string;
  trainSamples: number;
  testSamples: number;
}

function trainLogReg(
  X_train: number[][],
  y_train: number[],
  learningRate = 0.1,
  epochs = 1000,
): { weights: number[]; bias: number } {
  const n = X_train[0].length;
  const m = X_train.length;
  let weights = new Array<number>(n).fill(0);
  let bias = 0;

  for (let epoch = 0; epoch < epochs; epoch++) {
    const gradW = new Array<number>(n).fill(0);
    let gradB = 0;

    for (let i = 0; i < m; i++) {
      const z =
        weights.reduce((sum, w, j) => sum + w * X_train[i][j], 0) + bias;
      const pred = sigmoid(z);
      const err = pred - y_train[i];

      for (let j = 0; j < n; j++) {
        gradW[j] += err * X_train[i][j];
      }
      gradB += err;
    }

    for (let j = 0; j < n; j++) {
      weights[j] -= (learningRate / m) * gradW[j];
    }
    bias -= (learningRate / m) * gradB;
  }

  return { weights, bias };
}

// ── Metrics ────────────────────────────────────────────────────────────────────

function computeMetrics(
  yTrue: number[],
  yPred: number[],
): { accuracy: number; precision: number; recall: number; f1: number } {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (let i = 0; i < yTrue.length; i++) {
    if (yTrue[i] === 1 && yPred[i] === 1) tp++;
    else if (yTrue[i] === 0 && yPred[i] === 1) fp++;
    else if (yTrue[i] === 0 && yPred[i] === 0) tn++;
    else fn++;
  }

  const accuracy = (tp + tn) / (tp + fp + tn + fn);
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
  const f1 =
    precision + recall === 0
      ? 0
      : (2 * precision * recall) / (precision + recall);

  return { accuracy, precision, recall, f1 };
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function shuffle<T>(arr: T[], seed = 42): T[] {
  const out = [...arr];
  let s = seed;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    const j = Math.abs(s) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ── Main ───────────────────────────────────────────────────────────────────────

function main(): void {
  // 1. Load samples
  if (!fs.existsSync(TRAINING_SAMPLES_FILE)) {
    console.error(
      `[train] Training samples not found at ${TRAINING_SAMPLES_FILE}. ` +
        "Run prepare-training-data.ts first.",
    );
    process.exit(1);
  }

  const raw: TrainingSample[] = JSON.parse(
    fs.readFileSync(TRAINING_SAMPLES_FILE, "utf-8"),
  );

  if (raw.length === 0) {
    console.warn("[train] No training samples — writing zero-weights model.");
    const emptyModel: LogRegModel = {
      weights: new Array(FEATURE_COLUMNS.length).fill(0),
      bias: 0,
      scaler: {
        min: new Array(FEATURE_COLUMNS.length).fill(0),
        range: new Array(FEATURE_COLUMNS.length).fill(1),
      },
      featureColumns: FEATURE_COLUMNS,
      trainedAt: new Date().toISOString(),
      trainSamples: 0,
      testSamples: 0,
    };
    const emptyMetrics = {
      accuracy: 0,
      precision: 0,
      recall: 0,
      f1: 0,
      trainSamples: 0,
      testSamples: 0,
      trainedAt: emptyModel.trainedAt,
      modelVersion: "v1",
    };
    const outDir = path.dirname(MODEL_OUTPUT_FILE);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(MODEL_OUTPUT_FILE, JSON.stringify(emptyModel, null, 2));
    fs.writeFileSync(METRICS_OUTPUT_FILE, JSON.stringify(emptyMetrics, null, 2));
    console.log("[train] Done (empty dataset).");
    return;
  }

  // 2. Build feature matrix
  const shuffled = shuffle(raw);
  const X: number[][] = shuffled.map((s) =>
    FEATURE_COLUMNS.map((col) => s[col] as number),
  );
  const y: number[] = shuffled.map((s) => s.is_scam);

  // 3. 80/20 split
  const splitIdx = Math.floor(X.length * 0.8);
  const X_train = X.slice(0, splitIdx);
  const y_train = y.slice(0, splitIdx);
  const X_test = X.slice(splitIdx);
  const y_test = y.slice(splitIdx);

  console.log(
    `[train] Total: ${X.length}  Train: ${X_train.length}  Test: ${X_test.length}`,
  );

  // 4. Normalise
  const scaler = computeScaler(X_train);
  const X_train_scaled = applyScaler(X_train, scaler);
  const X_test_scaled = applyScaler(X_test, scaler);

  // 5. Train
  console.log("[train] Fitting logistic regression…");
  const { weights, bias } = trainLogReg(X_train_scaled, y_train);

  // 6. Evaluate on test set
  const y_pred_test = X_test_scaled.map((row) => {
    const z =
      weights.reduce((sum, w, j) => sum + w * row[j], 0) + bias;
    return sigmoid(z) >= 0.5 ? 1 : 0;
  });

  const metrics = computeMetrics(y_test, y_pred_test);
  console.log(`[train] Accuracy:  ${(metrics.accuracy * 100).toFixed(1)}%`);
  console.log(`[train] Precision: ${(metrics.precision * 100).toFixed(1)}%`);
  console.log(`[train] Recall:    ${(metrics.recall * 100).toFixed(1)}%`);
  console.log(`[train] F1:        ${(metrics.f1 * 100).toFixed(1)}%`);

  // 7. Save model
  const trainedAt = new Date().toISOString();
  const model: LogRegModel = {
    weights,
    bias,
    scaler,
    featureColumns: FEATURE_COLUMNS,
    trainedAt,
    trainSamples: X_train.length,
    testSamples: X_test.length,
  };

  const outDir = path.dirname(MODEL_OUTPUT_FILE);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(MODEL_OUTPUT_FILE, JSON.stringify(model, null, 2));
  console.log(`[train] Model saved → ${MODEL_OUTPUT_FILE}`);

  // 8. Save metrics
  const metricsOutput = {
    ...metrics,
    trainSamples: X_train.length,
    testSamples: X_test.length,
    trainedAt,
    modelVersion: "v1",
  };
  fs.writeFileSync(METRICS_OUTPUT_FILE, JSON.stringify(metricsOutput, null, 2));
  console.log(`[train] Metrics saved → ${METRICS_OUTPUT_FILE}`);
}

main();
