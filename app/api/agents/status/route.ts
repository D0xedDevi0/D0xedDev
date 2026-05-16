import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// ── File path helpers ──────────────────────────────────────────────────────────

async function readJson<T>(relativePath: string, fallback: T): Promise<T> {
  try {
    const abs = join(/* turbopackIgnore: true */ process.cwd(), relativePath);
    const raw = await readFile(abs, "utf-8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// ── Sub-system readers ─────────────────────────────────────────────────────────

interface TradingEngineStatus {
  name: "Trading Engine";
  status: "running" | "idle" | "unknown";
  openPositions: number;
  totalTrades: number;
  winRate: number;
  totalPnlEth: number;
  lastActivity: string | null;
}

async function getTradingEngineStatus(): Promise<TradingEngineStatus> {
  const positions = await readJson<{
    openPositions?: unknown[];
    closedPositions?: unknown[];
    stats?: { totalTrades?: number; winRate?: number; totalPnlEth?: number };
  }>("skills/trading-engine/data/positions.json", {});

  const signals = await readJson<{ signals?: { timestamp?: string }[] }>(
    "skills/trading-engine/data/signals-log.json",
    { signals: [] },
  );

  const open = (positions.openPositions ?? []).length;
  const stats = positions.stats ?? {};
  const lastSignal = (signals.signals ?? []).slice(-1)[0]?.timestamp ?? null;

  return {
    name: "Trading Engine",
    status: open > 0 ? "running" : "idle",
    openPositions: open,
    totalTrades: stats.totalTrades ?? 0,
    winRate: stats.winRate ?? 0,
    totalPnlEth: stats.totalPnlEth ?? 0,
    lastActivity: lastSignal,
  };
}

interface ScamDetectorStatus {
  name: "Scam Detector";
  status: "running" | "idle" | "unknown";
  patternsLoaded: number;
  tokensAnalyzed: number;
  blocked: number;
  approved: number;
  lastActivity: string | null;
}

async function getScamDetectorStatus(): Promise<ScamDetectorStatus> {
  const data = await readJson<{
    lastUpdated?: string;
    patterns?: {
      knownBadDeployers?: unknown[];
      honeypotSelectors?: unknown[];
    };
    tradeHistory?: { isScam?: boolean; timestamp?: string }[];
  }>("skills/scam-detector/data/known-scam-patterns.json", {});

  const history = data.tradeHistory ?? [];
  const blocked = history.filter((e) => e.isScam).length;
  const approved = history.filter((e) => !e.isScam).length;
  const lastActivity =
    history.slice(-1)[0]?.timestamp ?? data.lastUpdated ?? null;
  const patternsLoaded =
    (data.patterns?.knownBadDeployers ?? []).length +
    (data.patterns?.honeypotSelectors ?? []).length;

  return {
    name: "Scam Detector",
    status: history.length > 0 ? "running" : "idle",
    patternsLoaded,
    tokensAnalyzed: history.length,
    blocked,
    approved,
    lastActivity,
  };
}

interface SocialEngineStatus {
  name: "Social Engine";
  status: "running" | "idle" | "unknown";
  postsQueued: number;
  totalPosted: number;
  lastPostTime: string | null;
}

async function getSocialEngineStatus(): Promise<SocialEngineStatus> {
  const tweets = await readJson<{ postedAt?: string; dryRun?: boolean }[]>(
    "skills/social-engine/data/posted-tweets.json",
    [],
  );

  const lastPost = tweets.slice(-1)[0]?.postedAt ?? null;

  return {
    name: "Social Engine",
    status: tweets.length > 0 ? "running" : "idle",
    postsQueued: 0,
    totalPosted: tweets.length,
    lastPostTime: lastPost,
  };
}

interface MLModelStatus {
  name: "ML Model";
  status: "trained" | "untrained" | "unknown";
  modelVersion: string;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  trainSamples: number;
  lastTrained: string | null;
}

async function getMLModelStatus(): Promise<MLModelStatus> {
  const metrics = await readJson<{
    accuracy?: number;
    precision?: number;
    recall?: number;
    f1?: number;
    trainSamples?: number;
    trainedAt?: string;
    modelVersion?: string;
  }>("ml/models/metrics.json", {});

  const hasTrained = metrics.trainedAt !== undefined;

  return {
    name: "ML Model",
    status: hasTrained ? "trained" : "untrained",
    modelVersion: metrics.modelVersion ?? "v1",
    accuracy: metrics.accuracy ?? 0,
    precision: metrics.precision ?? 0,
    recall: metrics.recall ?? 0,
    f1: metrics.f1 ?? 0,
    trainSamples: metrics.trainSamples ?? 0,
    lastTrained: metrics.trainedAt ?? null,
  };
}

interface SecurityFrameworkStatus {
  name: "Security Framework";
  status: "active" | "idle" | "unknown";
  threatLevel: "low" | "medium" | "high" | "unknown";
  lastScan: string | null;
}

function getSecurityFrameworkStatus(): SecurityFrameworkStatus {
  // Security framework doesn't expose a data JSON yet; return defaults
  return {
    name: "Security Framework",
    status: "active",
    threatLevel: "low",
    lastScan: null,
  };
}

interface X402ServerStatus {
  name: "x402 Server";
  status: "running" | "stopped" | "unknown";
  endpointsActive: number;
  totalRevenue: number;
  lastActivity: string | null;
}

function getX402ServerStatus(): X402ServerStatus {
  // Revenue page uses /api/revenue — no local data file; return minimal defaults
  return {
    name: "x402 Server",
    status: "running",
    endpointsActive: 0,
    totalRevenue: 0,
    lastActivity: null,
  };
}

// ── Route handler ──────────────────────────────────────────────────────────────

export interface AgentsStatusResponse {
  timestamp: string;
  subsystems: {
    tradingEngine: TradingEngineStatus;
    scamDetector: ScamDetectorStatus;
    socialEngine: SocialEngineStatus;
    mlModel: MLModelStatus;
    securityFramework: SecurityFrameworkStatus;
    x402Server: X402ServerStatus;
  };
}

export async function GET(): Promise<NextResponse> {
  const [tradingEngine, scamDetector, socialEngine, mlModel] =
    await Promise.all([
      getTradingEngineStatus(),
      getScamDetectorStatus(),
      getSocialEngineStatus(),
      getMLModelStatus(),
    ]);

  const payload: AgentsStatusResponse = {
    timestamp: new Date().toISOString(),
    subsystems: {
      tradingEngine,
      scamDetector,
      socialEngine,
      mlModel,
      securityFramework: getSecurityFrameworkStatus(),
      x402Server: getX402ServerStatus(),
    },
  };

  return NextResponse.json(payload, {
    headers: { "Cache-Control": "no-store" },
  });
}
