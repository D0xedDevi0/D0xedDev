#!/usr/bin/env node

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { constants as osConstants } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..");
const dataDir = resolve(repoRoot, "skills/social-engine/data");
const defaultLogPathPrefix = "logs/social-engine-live-";
const liveWindowReceiptsPath = resolve(dataDir, "live-window-receipts.json");
const postedTweetsPath = resolve(dataDir, "posted-tweets.json");
const engagementLogPath = resolve(dataDir, "engagement-log.json");

const SAFE_LIVE_ENV_DEFAULTS = {
  SOCIAL_AUTO_REPLY_TIER: "safe_only",
  SOCIAL_REPLY_TO_EXISTING_BACKLOG: "false",
  VISUAL_ENGINE_ENABLED: "false",
} as const;

type ControllerMode = "dry-run" | "live";

type ControllerOptions = {
  mode: ControllerMode;
  durationMinutes: number;
  postIntervalMinutes: number;
  mentionPollSeconds: number;
  initialPostOnStart: boolean;
  schedulerEnabled: boolean;
  safeOnlyReplies: boolean;
  backlogReplies: boolean;
  visualEngine: boolean;
  platforms: string;
  logPath: string;
  recapPath: string;
  skipDoctor: boolean;
};

type JsonRecord = Record<string, unknown>;

type LiveWindowReceipt = {
  kind?: string;
  event?: string;
  generatedAt?: string;
  mode?: string;
  window?: {
    selfStopConfigured?: boolean;
    maxRuntimeMinutes?: number | null;
  };
  sideEffects?: JsonRecord;
};

const SECRET_PATTERNS: RegExp[] = [
  /APPROVE EXECUTION/g,
  /Bearer\s+[A-Za-z0-9._~+/=-]+/gi,
  /gh[pousr]_[A-Za-z0-9_]+/g,
  /sk-[A-Za-z0-9_-]+/g,
  /xox[baprs]-[A-Za-z0-9-]+/g,
  /-----BEGIN [A-Z ]*SENSITIVE PEM-----[\s\S]*?-----END [A-Z ]*SENSITIVE PEM-----/g,
  /([A-Z0-9_]*(?:TOKEN|SECRET|KEY|PASSWORD|PRIVATE)[A-Z0-9_]*=)[^\s]+/gi,
];

const trackedSecretValues = ["$1[REDACTED]"];

function redact(value: string): string {
  let redacted = value;
  for (const secretValue of trackedSecretValues) {
    redacted = redacted.split(secretValue).join("[REDACTED]");
  }
  return SECRET_PATTERNS.reduce(
    (text, pattern) => text.replace(pattern, "[REDACTED]"),
    redacted,
  );
}

function usage(): string {
  return `Social live-run controller\n\nUsage:\n  npx tsx scripts/social-live-run-controller.ts --dry-run [--duration-minutes 5]\n  npx tsx scripts/social-live-run-controller.ts --live --duration-minutes 180\n\nOptions:\n  --dry-run                      Force safe dry-run mode (default)\n  --live                         Run live mode; requires SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION\n  --duration-minutes <number>    Required positive bounded runtime; recommended live value: 180\n  --post-interval-minutes <n>    Scheduler interval; default 60\n  --mention-poll-seconds <n>     Mention read interval; default 180\n  --no-initial-post              Disable initial scheduled post\n  --no-scheduler                 Disable periodic scheduler\n  --allow-backlog-replies        Enable reply backlog processing (default false)\n  --enable-visual-engine         Enable visual engine (default false)\n  --platforms <list>             SOCIAL_PLATFORMS_ENABLED value; default twitter\n  --log-path <path>              Private process log path\n  --recap-path <path>            Private recap JSON path\n  --skip-doctor                  Skip strict doctor; dry-run/dev only\n`;
}

function parsePositiveNumber(name: string, value: string | undefined): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive number`);
  }
  return parsed;
}

function parseArgs(argv = process.argv.slice(2)): ControllerOptions {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const options: ControllerOptions = {
    mode: "dry-run",
    durationMinutes: 5,
    postIntervalMinutes: 60,
    mentionPollSeconds: 180,
    initialPostOnStart: true,
    schedulerEnabled: true,
    safeOnlyReplies: true,
    backlogReplies: false,
    visualEngine: false,
    platforms: "twitter",
    logPath: resolve(repoRoot, `${defaultLogPathPrefix}${timestamp}.log`),
    recapPath: resolve(
      repoRoot,
      `${defaultLogPathPrefix}${timestamp}-recap.json`,
    ),
    skipDoctor: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    switch (arg) {
      case "--help":
      case "-h":
        console.log(usage());
        process.exit(0);
      case "--dry-run":
        options.mode = "dry-run";
        break;
      case "--live":
        options.mode = "live";
        options.durationMinutes = 180;
        break;
      case "--duration-minutes":
        options.durationMinutes = parsePositiveNumber(arg, argv[++index]);
        break;
      case "--post-interval-minutes":
        options.postIntervalMinutes = parsePositiveNumber(arg, argv[++index]);
        break;
      case "--mention-poll-seconds":
        options.mentionPollSeconds = parsePositiveNumber(arg, argv[++index]);
        break;
      case "--no-initial-post":
        options.initialPostOnStart = false;
        break;
      case "--no-scheduler":
        options.schedulerEnabled = false;
        break;
      case "--allow-backlog-replies":
        options.backlogReplies = true;
        break;
      case "--enable-visual-engine":
        options.visualEngine = true;
        break;
      case "--platforms":
        options.platforms = argv[++index] || "";
        break;
      case "--log-path":
        options.logPath = resolve(repoRoot, argv[++index] || "");
        break;
      case "--recap-path":
        options.recapPath = resolve(repoRoot, argv[++index] || "");
        break;
      case "--skip-doctor":
        options.skipDoctor = true;
        break;
      default:
        throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (!options.platforms.trim())
    throw new Error("--platforms must not be empty");
  if (options.mode === "live" && options.durationMinutes <= 0) {
    throw new Error("Live mode requires a bounded --duration-minutes value");
  }
  return options;
}

function readJson(path: string): unknown {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf-8")) as unknown;
  } catch {
    return null;
  }
}

function readArrayFromRuntimeFile(path: string, key: string): unknown[] {
  const raw = readJson(path);
  if (Array.isArray(raw)) return raw;
  if (
    raw &&
    typeof raw === "object" &&
    Array.isArray((raw as Record<string, unknown>)[key])
  ) {
    return (raw as Record<string, unknown>)[key] as unknown[];
  }
  return [];
}

function latestLiveWindowReceipt(): LiveWindowReceipt | null {
  return (
    readArrayFromRuntimeFile(liveWindowReceiptsPath, "receipts").find(
      (item): item is LiveWindowReceipt =>
        Boolean(item) &&
        typeof item === "object" &&
        !Array.isArray(item) &&
        (item as LiveWindowReceipt).kind === "social_live_window_receipt",
    ) ?? null
  );
}

function countPostedTweetsSince(startedAtMs: number): number {
  return readArrayFromRuntimeFile(postedTweetsPath, "tweets").filter((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return false;
    const timestamp = String(
      (item as JsonRecord).timestamp ?? (item as JsonRecord).postedAt ?? "",
    );
    const parsed = Date.parse(timestamp);
    return Number.isFinite(parsed) && parsed >= startedAtMs;
  }).length;
}

function countBlockedEventsSince(startedAtMs: number): number {
  return readArrayFromRuntimeFile(engagementLogPath, "events").filter(
    (item) => {
      if (!item || typeof item !== "object" || Array.isArray(item))
        return false;
      const record = item as JsonRecord;
      const text = JSON.stringify(record).toLowerCase();
      const timestamp = String(
        record.timestamp ?? record.generatedAt ?? record.createdAt ?? "",
      );
      const parsed = Date.parse(timestamp);
      return (
        Number.isFinite(parsed) &&
        parsed >= startedAtMs &&
        /(blocked|safety|skipped|escalat)/.test(text)
      );
    },
  ).length;
}

function checkNoExistingWriter(): void {
  const result = spawnSync("ps", ["-eo", "pid=,ppid=,stat=,etime=,args="], {
    encoding: "utf-8",
  });
  const output = result.stdout || "";
  const matches = output
    .split("\n")
    .filter((line) =>
      /npm run social:start|skills\/social-engine\/scripts\/start-engine|tsx.*start-engine/.test(
        line,
      ),
    )
    .filter((line) => !line.includes("social-live-run-controller"))
    .filter(Boolean);

  if (matches.length > 0) {
    throw new Error(
      `Existing social writer detected; refusing to start another writer. Matches: ${matches.join(" | ")}`,
    );
  }
}

function runDoctor(env: NodeJS.ProcessEnv, options: ControllerOptions): void {
  if (options.skipDoctor) {
    console.warn(
      "[social-live-run-controller] Strict doctor skipped by --skip-doctor.",
    );
    return;
  }

  const result = spawnSync(
    "npx",
    ["tsx", "scripts/social-deploy-doctor.ts", "--strict"],
    {
      cwd: repoRoot,
      env,
      encoding: "utf-8",
    },
  );

  if (result.status !== 0) {
    const output = redact(
      `${result.stdout || ""}\n${result.stderr || ""}`,
    ).trim();
    throw new Error(`Strict social doctor failed; refusing launch.\n${output}`);
  }
}

function buildLaunchEnv(options: ControllerOptions): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    SOCIAL_DRY_RUN: options.mode === "live" ? "false" : "true",
    SOCIAL_PLATFORMS_ENABLED: options.platforms,
    SOCIAL_AUTO_REPLY_TIER: options.safeOnlyReplies
      ? SAFE_LIVE_ENV_DEFAULTS.SOCIAL_AUTO_REPLY_TIER
      : "off",
    SOCIAL_REPLY_TO_EXISTING_BACKLOG: options.backlogReplies
      ? "true"
      : SAFE_LIVE_ENV_DEFAULTS.SOCIAL_REPLY_TO_EXISTING_BACKLOG,
    SOCIAL_INITIAL_POST_ON_START: options.initialPostOnStart ? "true" : "false",
    SOCIAL_SCHEDULER_ENABLED: options.schedulerEnabled ? "true" : "false",
    SOCIAL_POST_INTERVAL_MINUTES: String(options.postIntervalMinutes),
    SOCIAL_MENTION_POLL_SECONDS: String(options.mentionPollSeconds),
    SOCIAL_TIMER_UNREF: "false",
    SOCIAL_MAX_RUNTIME_MS: undefined,
    SOCIAL_MAX_RUNTIME_SECONDS: undefined,
    SOCIAL_MAX_RUNTIME_MINUTES: String(options.durationMinutes),
    VISUAL_ENGINE_ENABLED: options.visualEngine
      ? "true"
      : SAFE_LIVE_ENV_DEFAULTS.VISUAL_ENGINE_ENABLED,
  };

  if (options.mode === "live") {
    if (env.SOCIAL_LIVE_POSTING_APPROVED !== "APPROVE EXECUTION") {
      throw new Error(
        "Live mode requires SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION in the caller environment.",
      );
    }
  } else {
    delete env.SOCIAL_LIVE_POSTING_APPROVED;
  }

  return env;
}

function buildRecap(
  options: ControllerOptions,
  startedAt: string,
  status: string,
  exitCode: number | null,
  exitSignal: NodeJS.Signals | null = null,
): JsonRecord {
  const startedAtMs = Date.parse(startedAt);
  const latestReceipt = latestLiveWindowReceipt();
  return {
    kind: "social_live_run_controller_recap",
    generatedAt: new Date().toISOString(),
    status,
    exitCode,
    signal: exitSignal,
    mode: options.mode,
    logPath: options.logPath,
    durationMinutes: options.durationMinutes,
    posture: {
      platforms: options.platforms,
      initialPostOnStart: options.initialPostOnStart,
      schedulerEnabled: options.schedulerEnabled,
      postIntervalMinutes: options.postIntervalMinutes,
      mentionPollSeconds: options.mentionPollSeconds,
      safeOnlyReplies: options.safeOnlyReplies,
      backlogRepliesEnabled: options.backlogReplies,
      visualEngineEnabled: options.visualEngine,
      selfStopConfigured: true,
    },
    counters: {
      postedTweetsSinceStart: countPostedTweetsSince(startedAtMs),
      blockedOrSkippedEventsSinceStart: countBlockedEventsSince(startedAtMs),
    },
    latestLiveWindowReceipt: latestReceipt,
    runtimeFiles: {
      liveWindowReceiptsPath,
      postedTweetsPath,
      engagementLogPath,
    },
  };
}

function writeRecap(path: string, recap: JsonRecord): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${redact(JSON.stringify(recap, null, 2))}\n`);
}

function signalToExitCode(signal: NodeJS.Signals | null): number {
  if (!signal) return 1;
  const sigNum = (osConstants.signals as Record<string, number>)[signal];
  return typeof sigNum === "number" ? 128 + sigNum : 1;
}

async function main(): Promise<void> {
  const options = parseArgs();
  const startedAt = new Date().toISOString();
  const env = buildLaunchEnv(options);

  mkdirSync(dirname(options.logPath), { recursive: true });
  mkdirSync(dirname(options.recapPath), { recursive: true });

  checkNoExistingWriter();
  runDoctor(env, options);

  const child = spawn(
    "npx",
    ["tsx", "skills/social-engine/scripts/start-engine.ts"],
    {
      cwd: repoRoot,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  let requestedSignal: NodeJS.Signals | null = null;
  const logChunks: string[] = [];
  const appendLog = (chunk: Buffer | string) => {
    const text = redact(String(chunk));
    logChunks.push(text);
    writeFileSync(options.logPath, logChunks.join(""), "utf-8");
    process.stdout.write(text);
  };

  child.stdout?.on("data", appendLog);
  child.stderr?.on("data", appendLog);

  const terminate = (signal: NodeJS.Signals) => {
    requestedSignal = signal;
    console.warn(`[social-live-run-controller] Received ${signal}; forwarding to child process.`);
    child.kill(signal);
  };
  process.on("SIGINT", () => terminate("SIGINT"));
  process.on("SIGTERM", () => terminate("SIGTERM"));

  const exitResult = await new Promise<{
    code: number | null;
    signal: NodeJS.Signals | null;
  }>((resolveExit) => {
    child.on("exit", (code, signal) =>
      resolveExit({ code, signal: signal as NodeJS.Signals | null }),
    );
  });

  const { code: exitCode, signal: exitSignal } = exitResult;
  const recapSignal = requestedSignal ?? exitSignal;
  const status = recapSignal ? "terminated" : exitCode === 0 ? "completed" : "failed";
  const recap = buildRecap(options, startedAt, status, exitCode, recapSignal);
  writeRecap(options.recapPath, recap);
  console.log(
    `[social-live-run-controller] Recap written: ${options.recapPath}`,
  );
  process.exit(recapSignal ? signalToExitCode(recapSignal) : (exitCode ?? 1));
}

main().catch((err) => {
  console.error(
    `[social-live-run-controller] ${redact((err as Error).message)}`,
  );
  process.exit(1);
});
