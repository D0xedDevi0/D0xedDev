import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildAutonomousGoalPlanFromRuntimeSnapshot,
  buildAutonomousGoalPromptContext,
  buildAutonomyDecisionReceipt,
  buildAutonomyDecisionReceiptPromptContext,
  type AutonomousGoalPlan,
  type AutonomyDecisionReceipt,
} from "./autonomous-decision-engine.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(__dirname, "../data");

export interface AutonomousDecisionPlanRuntimePaths {
  postsPath?: string;
  engagementLogPath?: string;
  performanceMemoryPath?: string;
  signalDraftQueuePath?: string;
  tradingSignalsPath?: string;
  autonomyMemoryPath?: string;
  killSwitchPath?: string;
}

export interface AutonomousDecisionPlanRuntimeOptions {
  now?: Date | string | number;
  timezone?: string;
  env?: Record<string, string | undefined>;
  paths?: AutonomousDecisionPlanRuntimePaths;
}

export interface AutonomousDecisionPlanRuntimeResult {
  plan: AutonomousGoalPlan;
  receipt: AutonomyDecisionReceipt;
  promptContext: string;
}

async function readJsonFile<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf-8")) as T;
  } catch {
    return fallback;
  }
}

export async function buildAutonomousDecisionPlanFromRuntime(
  options: AutonomousDecisionPlanRuntimeOptions = {},
): Promise<AutonomousDecisionPlanRuntimeResult> {
  const paths = options.paths ?? {};
  const [
    posts,
    engagementLog,
    performanceMemory,
    signalDraftQueue,
    tradingSignals,
    autonomyMemory,
    killSwitch,
  ] = await Promise.all([
    readJsonFile<Array<Record<string, unknown>>>(
      paths.postsPath ?? resolve(DATA_DIR, "posted-tweets.json"),
      [],
    ),
    readJsonFile<Array<Record<string, unknown>>>(
      paths.engagementLogPath ?? resolve(DATA_DIR, "engagement-log.json"),
      [],
    ),
    readJsonFile<Record<string, unknown>>(
      paths.performanceMemoryPath ??
        resolve(DATA_DIR, "performance-memory.json"),
      {},
    ),
    readJsonFile<Record<string, unknown>>(
      paths.signalDraftQueuePath ??
        resolve(DATA_DIR, "signal-draft-queue.json"),
      {},
    ),
    readJsonFile<Record<string, unknown>>(
      paths.tradingSignalsPath ??
        resolve(__dirname, "../../trading-engine/data/signals-log.json"),
      {},
    ),
    readJsonFile<Record<string, unknown>>(
      paths.autonomyMemoryPath ?? resolve(DATA_DIR, "autonomy-memory.json"),
      {},
    ),
    readJsonFile<Record<string, unknown>>(
      paths.killSwitchPath ?? resolve(DATA_DIR, "kill-switch.json"),
      {},
    ),
  ]);

  const plan = buildAutonomousGoalPlanFromRuntimeSnapshot({
    now: options.now,
    timezone: options.timezone,
    env: options.env ?? process.env,
    posts,
    engagementLog,
    performanceMemory,
    signalDraftQueue,
    tradingSignals,
    autonomyMemory,
    killSwitch,
  });

  const receipt = buildAutonomyDecisionReceipt(plan, {
    source: "one-shot-autonomous-decision-plan",
  });

  return {
    plan,
    receipt,
    promptContext: [
      buildAutonomousGoalPromptContext(plan),
      "",
      buildAutonomyDecisionReceiptPromptContext(receipt),
    ].join("\n"),
  };
}

export async function runCli(): Promise<void> {
  const outputMode = process.argv.includes("--prompt") ? "prompt" : "json";
  const result = await buildAutonomousDecisionPlanFromRuntime({
    timezone: process.env.SOCIAL_AUTONOMY_TIMEZONE,
  });

  if (outputMode === "prompt") {
    console.log(result.promptContext);
    return;
  }

  console.log(
    JSON.stringify(
      {
        status: "success",
        data: result,
      },
      null,
      2,
    ),
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runCli().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
