/**
 * evaluate-model.ts
 * -----------------
 * Loads the saved logistic-regression model and an optional test split from
 * the training-samples file, runs predictions, outputs a confusion matrix and
 * per-class metrics, and appends the results to
 * ml/models/evaluation-history.json for regression tracking.
 *
 * Usage:
 *   npx ts-node ml/scripts/evaluate-model.ts
 */

import fs from "fs";
import path from "path";
import type { TrainingSample } from "./prepare-training-data";
import { FEATURE_COLUMNS } from "./train-model";

// ── Paths ──────────────────────────────────────────────────────────────────────

const REPO_ROOT = path.resolve(__dirname, "../..");
const TRAINING_SAMPLES_FILE = path.join(REPO_ROOT, "ml/data/training-samples.json");
const MODEL_FILE = path.join(REPO_ROOT, "ml/models/scam-classifier-v1.json");
const EVAL_HISTORY_FILE = path.join(REPO_ROOT, "ml/models/evaluation-history.json");

// ── Types ──────────────────────────────────────────────────────────────────────

interface LogRegModel {
  weights: number[];
  bias: number;
  scaler: { min: number[]; range: number[] };
  featureColumns: string[];
  trainedAt: string;
  trainSamples: number;
  testSamples: number;
}

interface EvalEntry {
  evaluatedAt: string;
  modelTrainedAt: string;
  totalSamples: number;
  testSamples: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  confusionMatrix: {
    tp: number;
    fp: number;
    tn: number;
    fn: number;
  };
  perClass: {
    scam: { precision: number; recall: number; f1: number; support: number };
    legit: { precision: number; recall: number; f1: number; support: number };
  };
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

function applyScaler(
  X: number[][],
  scaler: { min: number[]; range: number[] },
): number[][] {
  return X.map((row) =>
    row.map((v, j) => (v - scaler.min[j]) / scaler.range[j]),
  );
}

function shuffle<T>(arr: T[], seed = 99): T[] {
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
  // Load model
  if (!fs.existsSync(MODEL_FILE)) {
    console.error(
      `[evaluate] Model not found at ${MODEL_FILE}. Run train-model.ts first.`,
    );
    process.exit(1);
  }
  const model: LogRegModel = JSON.parse(fs.readFileSync(MODEL_FILE, "utf-8"));

  // Load test data (use the 20% held-out portion with the same seed as train-model)
  if (!fs.existsSync(TRAINING_SAMPLES_FILE)) {
    console.error(
      `[evaluate] Training samples not found at ${TRAINING_SAMPLES_FILE}.`,
    );
    process.exit(1);
  }
  const allSamples: TrainingSample[] = JSON.parse(
    fs.readFileSync(TRAINING_SAMPLES_FILE, "utf-8"),
  );

  if (allSamples.length === 0) {
    console.warn("[evaluate] No samples to evaluate.");
    return;
  }

  const shuffled = shuffle(allSamples, 42); // same seed as train-model
  const splitIdx = Math.floor(shuffled.length * 0.8);
  const testSamples = shuffled.slice(splitIdx);

  const featureCols = (model.featureColumns as (keyof TrainingSample)[]).length
    ? (model.featureColumns as (keyof TrainingSample)[])
    : (FEATURE_COLUMNS as (keyof TrainingSample)[]);

  const X_test: number[][] = testSamples.map((s) =>
    featureCols.map((col) => s[col] as number),
  );
  const y_test: number[] = testSamples.map((s) => s.is_scam);

  const X_scaled = applyScaler(X_test, model.scaler);

  // Predictions
  const y_pred: number[] = X_scaled.map((row) => {
    const z =
      model.weights.reduce((sum, w, j) => sum + w * row[j], 0) + model.bias;
    return sigmoid(z) >= 0.5 ? 1 : 0;
  });

  // Confusion matrix
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (let i = 0; i < y_test.length; i++) {
    if (y_test[i] === 1 && y_pred[i] === 1) tp++;
    else if (y_test[i] === 0 && y_pred[i] === 1) fp++;
    else if (y_test[i] === 0 && y_pred[i] === 0) tn++;
    else fn++;
  }

  const accuracy = (tp + tn) / (tp + fp + tn + fn);
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
  const f1 =
    precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);

  // Per-class metrics
  const scamPrecision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const scamRecall = tp + fn === 0 ? 0 : tp / (tp + fn);
  const scamF1 =
    scamPrecision + scamRecall === 0
      ? 0
      : (2 * scamPrecision * scamRecall) / (scamPrecision + scamRecall);

  const legitPrecision = tn + fn === 0 ? 0 : tn / (tn + fn);
  const legitRecall = tn + fp === 0 ? 0 : tn / (tn + fp);
  const legitF1 =
    legitPrecision + legitRecall === 0
      ? 0
      : (2 * legitPrecision * legitRecall) / (legitPrecision + legitRecall);

  const entry: EvalEntry = {
    evaluatedAt: new Date().toISOString(),
    modelTrainedAt: model.trainedAt,
    totalSamples: allSamples.length,
    testSamples: testSamples.length,
    accuracy,
    precision,
    recall,
    f1,
    confusionMatrix: { tp, fp, tn, fn },
    perClass: {
      scam: {
        precision: scamPrecision,
        recall: scamRecall,
        f1: scamF1,
        support: tp + fn,
      },
      legit: {
        precision: legitPrecision,
        recall: legitRecall,
        f1: legitF1,
        support: tn + fp,
      },
    },
  };

  console.log("\n[evaluate] ── Results ──────────────────────────────────");
  console.log(`  Test samples:  ${testSamples.length}`);
  console.log(`  Accuracy:      ${(accuracy * 100).toFixed(1)}%`);
  console.log(`  Precision:     ${(precision * 100).toFixed(1)}%`);
  console.log(`  Recall:        ${(recall * 100).toFixed(1)}%`);
  console.log(`  F1:            ${(f1 * 100).toFixed(1)}%`);
  console.log(`\n  Confusion matrix:`);
  console.log(`    TP=${tp}  FP=${fp}`);
  console.log(`    FN=${fn}  TN=${tn}`);
  console.log("────────────────────────────────────────────────────────\n");

  // Append to evaluation history
  const outDir = path.dirname(EVAL_HISTORY_FILE);
  fs.mkdirSync(outDir, { recursive: true });

  let history: EvalEntry[] = [];
  if (fs.existsSync(EVAL_HISTORY_FILE)) {
    try {
      history = JSON.parse(fs.readFileSync(EVAL_HISTORY_FILE, "utf-8"));
    } catch {
      history = [];
    }
  }
  history.push(entry);
  fs.writeFileSync(EVAL_HISTORY_FILE, JSON.stringify(history, null, 2));
  console.log(`[evaluate] Results appended → ${EVAL_HISTORY_FILE}`);
}

main();
