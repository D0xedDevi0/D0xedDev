/**
 * Social Engine — Autonomous Decision Engine
 *
 * Pure goal-setting helpers for Phase 30 autonomy. This module converts current
 * growth targets, social-learning hints, and safety posture into advisory daily
 * and weekly goals. It does not post, trade, call providers, or read secrets.
 */

import type { ContentStyle } from "./content-generator.js";
import {
  buildLearningInsights,
  scorePerformanceMetrics,
  type PerformanceMetrics,
} from "./social-learning.js";

export type AutonomousPlanStatus = "active" | "paused";
export type AutonomyTier = "observer" | "review_first" | "controlled_live";
export type SleepWakeState = "awake" | "maintenance" | "sleep";
export type PostingIntensity = "boost" | "normal" | "reduce";
export type AutonomousGoalAction =
  | "draft_review"
  | "reply_review"
  | "strategy_adjustment"
  | "publish_live";
export type MarketNarrativePosture =
  | "risk_on"
  | "risk_off"
  | "mixed"
  | "observe";
export type MarketSignalOutcome = "BUY" | "CAUTION" | "BLOCK" | "AVOID";
export type SelfHealingStrategyStatus = "active" | "stable" | "paused";
export type SelfHealingSeverity = "none" | "watch" | "critical" | "paused";
export type CrossAgentNegotiationStatus = "active" | "paused";
export type CrossAgentConsensus =
  | "growth_watch"
  | "market_watch"
  | "risk_escalation"
  | "observe";
export type CrossAgentName = "social" | "trading" | "scam_detector";
export type CrossAgentStance = "promote" | "caution" | "block" | "observe";
export type CrossAgentActionType =
  | "draft_review"
  | "monitor"
  | "strategy_adjustment";
export type AutonomyMemoryStatus = "active" | "paused";
export type AutonomyMemoryStrategyStatus =
  | "winning"
  | "fatigued"
  | "blocked"
  | "neutral";
export type AutonomyMemoryEventSeverity = "low" | "medium" | "high";

export interface AutonomyMemoryStrategyInput {
  id?: string;
  label?: string;
  status?: AutonomyMemoryStrategyStatus | string;
  topic?: string;
  style?: ContentStyle | string;
  confidence?: number;
  lastSeenAt?: string;
  lesson?: string;
}

export interface AutonomyMemoryInteractionInput {
  id?: string;
  platform?: string;
  author?: string;
  intent?: string;
  sentiment?: string;
  topic?: string;
  outcome?: string;
  occurredAt?: string;
  summary?: string;
}

export interface AutonomyMemoryEventInput {
  id?: string;
  type?: string;
  severity?: AutonomyMemoryEventSeverity | string;
  topic?: string;
  occurredAt?: string;
  summary?: string;
}

export interface AutonomyMemoryInput {
  strategies?: AutonomyMemoryStrategyInput[];
  interactions?: AutonomyMemoryInteractionInput[];
  events?: AutonomyMemoryEventInput[];
}

export interface AutonomyMemoryPlanInput {
  now?: Date | string | number;
  safety: AutonomousSafetyInput;
  memory?: AutonomyMemoryInput;
}

export interface AutonomyMemoryRecall {
  strategyWins: string[];
  strategyRisks: string[];
  interactionOpportunities: string[];
  riskEvents: string[];
  recentEvents: string[];
}

export interface AutonomyMemoryPlan {
  generatedAt: string;
  status: AutonomyMemoryStatus;
  recall: AutonomyMemoryRecall;
  recommendations: string[];
  constraints: string[];
}

export interface CrossAgentSocialInput {
  requestedNarrative?: string;
  pendingDrafts?: number;
  engagementGap?: number;
}

export interface CrossAgentScamDetectorInput {
  verdict?: MarketSignalOutcome | string;
  safetyScore?: number;
  criticalFlags?: string[];
  confidence?: number;
}

export interface CrossAgentNegotiationPlanInput {
  now?: Date | string | number;
  safety: AutonomousSafetyInput;
  social?: CrossAgentSocialInput;
  market?: MarketNarrativeInput;
  scamDetector?: CrossAgentScamDetectorInput;
}

export interface CrossAgentParticipant {
  agent: CrossAgentName;
  stance: CrossAgentStance;
  confidence: number;
  rationale: string;
}

export interface CrossAgentRecommendedAction {
  owner: CrossAgentName;
  action: CrossAgentActionType;
  priority: "low" | "medium" | "high";
  rationale: string;
  safetyGate: string;
}

export interface CrossAgentNegotiationPlan {
  generatedAt: string;
  status: CrossAgentNegotiationStatus;
  consensus: CrossAgentConsensus;
  participants: CrossAgentParticipant[];
  sharedContext: string[];
  recommendedActions: CrossAgentRecommendedAction[];
  constraints: string[];
}

export interface SelfHealingPerformanceEntryInput {
  id?: string;
  topic?: string;
  style?: ContentStyle | string;
  createdAt?: string;
  metrics?: Partial<PerformanceMetrics>;
}

export interface SelfHealingStrategyPlanInput {
  now?: Date | string | number;
  safety: AutonomousSafetyInput;
  metrics: Pick<AutonomousMetricsInput, "averageEngagementScore" | "engagementTarget">;
  performanceMemory?: {
    entries?: SelfHealingPerformanceEntryInput[];
  };
}

export interface SelfHealingTrigger {
  id: string;
  label: string;
  severity: Exclude<SelfHealingSeverity, "none" | "paused">;
  value: number;
  rationale: string;
}

export interface SelfHealingStrategyAction {
  id: string;
  action: "strategy_adjustment" | "monitor";
  rationale: string;
  safetyGate: string;
}

export interface SelfHealingStrategyPlan {
  generatedAt: string;
  status: SelfHealingStrategyStatus;
  severity: SelfHealingSeverity;
  summary: string;
  triggers: SelfHealingTrigger[];
  promotedTopics: string[];
  promotedStyles: ContentStyle[];
  reducedTopics: string[];
  reducedStyles: ContentStyle[];
  actions: SelfHealingStrategyAction[];
  constraints: string[];
}

export interface MarketSignalSummaryInput {
  total?: number;
  buy?: number;
  caution?: number;
  block?: number;
  averageSafetyScore?: number;
  invalidatedSignals?: number;
}

export interface MarketSignalInput {
  pair?: string;
  outcome?: MarketSignalOutcome | string;
  safetyScore?: number;
  riskScore?: number;
  liquidityEth?: number;
  thesis?: string;
  contractFlags?: string[];
}

export interface MarketNarrativeInput {
  baseTvlChange24hPct?: number;
  devioPriceChange24hPct?: number;
  tradingSignalSummary?: MarketSignalSummaryInput;
  topSignals?: MarketSignalInput[];
}

export interface MarketNarrativePlanInput {
  now?: Date | string | number;
  market?: MarketNarrativeInput;
  safety: AutonomousSafetyInput;
}

export interface MarketNarrativeTrigger {
  id: string;
  label: string;
  severity: "low" | "medium" | "high";
  value: number;
  rationale: string;
}

export interface MarketNarrativeFocus {
  topic: string;
  style: ContentStyle;
  angle: string;
}

export interface MarketNarrativeDraft {
  id: string;
  text: string;
  action: "draft_review";
  safetyGate: string;
}

export interface MarketNarrativePlan {
  generatedAt: string;
  status: AutonomousPlanStatus;
  posture: MarketNarrativePosture;
  summary: string;
  safety: {
    dryRun: boolean;
    livePostingAllowed: boolean;
    liveTradingAllowed: boolean;
    killSwitchActive: boolean;
  };
  triggers: MarketNarrativeTrigger[];
  primaryNarrative: MarketNarrativeFocus;
  recommendedDrafts: MarketNarrativeDraft[];
  constraints: string[];
}

export interface AutonomousSafetyInput {
  dryRun: boolean;
  livePostingEnabled: boolean;
  killSwitchActive: boolean;
  liveTradingEnabled: boolean;
}

export interface AutonomousMetricsInput {
  followers: number;
  followerTarget: number;
  weeklyPostCount: number;
  weeklyPostTarget: number;
  averageEngagementScore: number;
  engagementTarget: number;
  mentions24h: number;
  replyBacklog: number;
  pendingSignalDrafts: number;
  approvedSignalDrafts: number;
}

export interface AutonomousLearningInput {
  leanStyles?: ContentStyle[];
  leanTopics?: string[];
  avoidTopics?: string[];
  reduceTopics?: string[];
}

export interface SleepWakeWindow {
  id: string;
  startHour: number;
  endHour: number;
  weight: number;
  label?: string;
}

export interface SleepWakeInput {
  now?: Date | string | number;
  timezone?: string;
  windows?: SleepWakeWindow[];
}

export interface SleepWakeSchedule {
  state: SleepWakeState;
  timezone: string;
  localHour: number;
  currentWindow: SleepWakeWindow | null;
  postingIntensity: PostingIntensity;
  recommendedDraftMultiplier: number;
  recommendation: string;
  constraints: string[];
}

export interface AutonomousDecisionInput {
  now?: Date | string | number;
  timezone?: string;
  safety: AutonomousSafetyInput;
  metrics: AutonomousMetricsInput;
  learning?: AutonomousLearningInput;
  schedule?: SleepWakeInput;
  marketNarrative?: MarketNarrativeInput;
  selfHealingStrategy?: SelfHealingStrategyPlanInput["performanceMemory"];
  crossAgentNegotiation?: CrossAgentNegotiationPlanInput;
  autonomyMemory?: AutonomyMemoryInput;
}

export interface AutonomousRuntimeSnapshotInput {
  now?: Date | string | number;
  timezone?: string;
  env?: Record<string, string | undefined>;
  posts?: Array<Record<string, unknown>>;
  engagementLog?: Array<Record<string, unknown>>;
  performanceMemory?: Record<string, unknown>;
  signalDraftQueue?: Record<string, unknown>;
  tradingSignals?: Record<string, unknown>;
  autonomyMemory?: AutonomyMemoryInput | Record<string, unknown>;
  killSwitch?: Record<string, unknown>;
}

export interface AutonomousGoal {
  id: string;
  horizon: "daily" | "weekly";
  label: string;
  targetCount: number;
  currentCount: number;
  priority: "low" | "medium" | "high";
  action: AutonomousGoalAction;
  rationale: string;
  safetyGate: string;
}

export interface AutonomousContentFocus {
  primaryStyles: ContentStyle[];
  primaryTopics: string[];
  avoidTopics: string[];
  reduceTopics: string[];
}

export type AutonomyDecisionReceiptReviewStatus =
  | "pending_review"
  | "approved"
  | "rejected"
  | "unsafe";

export interface AutonomyDecisionReceiptOptions {
  source?: string;
  operator?: string;
  note?: string;
}

export interface AutonomyDecisionReceipt {
  kind: "autonomy_decision_receipt";
  generatedAt: string;
  source: string;
  summary: {
    status: AutonomousPlanStatus;
    autonomyTier: AutonomyTier;
    sleepWakeState: SleepWakeState;
    dailyGoalCount: number;
    weeklyGoalCount: number;
    recommendedActionCount: number;
  };
  review: {
    status: AutonomyDecisionReceiptReviewStatus;
    operator?: string;
    note?: string;
  };
  sideEffects: {
    livePostExecuted: false;
    tradeExecuted: false;
    providerCallExecuted: false;
  };
  safetyGates: string[];
  recommendedActions: string[];
  constraints: string[];
}

export interface AutonomousGoalPlan {
  generatedAt: string;
  timezone: string;
  status: AutonomousPlanStatus;
  autonomyTier: AutonomyTier;
  summary: string;
  safety: {
    dryRun: boolean;
    livePostingAllowed: boolean;
    liveTradingAllowed: boolean;
    killSwitchActive: boolean;
  };
  sleepWake: SleepWakeSchedule;
  selfHealingStrategy?: SelfHealingStrategyPlan;
  marketNarrative?: MarketNarrativePlan;
  crossAgentNegotiation?: CrossAgentNegotiationPlan;
  autonomyMemory?: AutonomyMemoryPlan;
  constraints: string[];
  contentFocus: AutonomousContentFocus;
  dailyGoals: AutonomousGoal[];
  weeklyGoals: AutonomousGoal[];
  recommendedNextActions: string[];
}

const DEFAULT_TIMEZONE = "America/New_York";
const DEFAULT_STYLES: ContentStyle[] = ["community", "alpha"];
const DEFAULT_TOPICS = ["Base builders", "x402 agents", "on-chain safety"];
const DEFAULT_SLEEP_WAKE_WINDOWS: SleepWakeWindow[] = [
  {
    id: "prime-morning",
    label: "morning builder window",
    startHour: 9,
    endHour: 13,
    weight: 1.35,
  },
  {
    id: "prime-afternoon",
    label: "afternoon builder window",
    startHour: 13,
    endHour: 18,
    weight: 1.15,
  },
  {
    id: "maintenance-evening",
    label: "evening maintenance window",
    startHour: 18,
    endHour: 0,
    weight: 0.8,
  },
  {
    id: "overnight-sleep",
    label: "overnight low-engagement window",
    startHour: 0,
    endHour: 9,
    weight: 0.25,
  },
];
const MAX_DAILY_REVIEW_DRAFTS = 5;
const MIN_DAILY_REVIEW_DRAFTS = 1;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

function numberFromEnv(
  env: Record<string, string | undefined>,
  keys: string[],
  fallback: number,
): number {
  for (const key of keys) {
    const value = Number(env[key]);
    if (Number.isFinite(value)) return value;
  }
  return fallback;
}

function asRecordArray(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value)
    ? value.filter(
        (item): item is Record<string, unknown> =>
          Boolean(item) && typeof item === "object" && !Array.isArray(item),
      )
    : [];
}

function timeFrom(value: unknown): number {
  const date = new Date(
    typeof value === "string" || typeof value === "number" ? value : 0,
  );
  const time = date.getTime();
  return Number.isFinite(time) ? time : 0;
}

function isWithinWindow(
  item: Record<string, unknown>,
  timestampKeys: string[],
  nowMs: number,
  windowMs: number,
): boolean {
  const timestamp = timestampKeys
    .map((key) => timeFrom(item[key]))
    .find((candidate) => candidate > 0);
  return Boolean(
    timestamp && timestamp >= nowMs - windowMs && timestamp <= nowMs,
  );
}

function normalizeStyle(value: unknown): ContentStyle {
  return value === "shitpost" ||
    value === "alpha" ||
    value === "scam-alert" ||
    value === "community"
    ? value
    : "community";
}

function average(values: number[]): number {
  const usable = values.filter(Number.isFinite);
  if (usable.length === 0) return 0;
  return (
    Math.round(
      (usable.reduce((sum, value) => sum + value, 0) / usable.length) * 100,
    ) / 100
  );
}

function safeNumber(value: unknown, fallback = 0): number {
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function sanitizeMemoryText(value: unknown, fallback = "memory item"): string {
  const raw = typeof value === "string" ? value : fallback;
  const scrubbed = raw
    .replace(/\b[A-Z0-9_]*(?:API[_\s-]?KEY|ACCESS[_\s-]?TOKEN|REFRESH[_\s-]?TOKEN|SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE[_\s-]?KEY)[A-Z0-9_]*\b\s*(?:[:=]|is|of)?\s*[^,.;\n]*/gi, "credential detail")
    .replace(/private\s+(?:key|wallet|seed phrase)[^,.;\n]*/gi, "sensitive credential detail")
    .replace(/seed\s+phrase[^,.;\n]*/gi, "sensitive credential detail")
    .replace(/\b(?:api\s*key|access\s*token|refresh\s*token|bearer\s+token|secret(?:[-_\s]?token)?|token|password|passwd|private\s*key)\b\s*(?:[:=]|is|of)?\s*[^,.;\n]*/gi, "credential detail")
    .replace(/\bBearer\s+[A-Za-z0-9._-]{8,}/gi, "credential detail")
    .replace(/\b(?:sk|pk|rk|ghp|github_pat)[-_][A-Za-z0-9_\-]{8,}/gi, "credential detail")
    .replace(/APPROVE EXECUTION/gi, "approval gate")
    .replace(/\b[A-Z0-9_]*(?:SECRET|TOKEN|KEY|PASSWORD)[A-Z0-9_]*\b/gi, "credential marker")
    .replace(/\bmust-not-leak\b/gi, "redacted detail")
    .trim();
  return (scrubbed || fallback).slice(0, 120);
}

function sanitizeReceiptGate(value: unknown): string {
  const gate = sanitizeMemoryText(value, "review gate");
  return /review|approval|dry-run|kill switch|advisory|separate/i.test(gate)
    ? gate
    : `Review-first gate: ${gate}`;
}

function sanitizeTopic(value: unknown, fallback = "memory context"): string {
  return sanitizeMemoryText(value, fallback);
}

function normalizeMemoryStatus(
  value: unknown,
): AutonomyMemoryStrategyStatus {
  return value === "winning" ||
    value === "fatigued" ||
    value === "blocked" ||
    value === "neutral"
    ? value
    : "neutral";
}

function normalizeMemorySeverity(
  value: unknown,
): AutonomyMemoryEventSeverity {
  return value === "high" || value === "medium" || value === "low"
    ? value
    : "low";
}

function normalizeAutonomyMemoryInput(
  value: AutonomyMemoryInput | Record<string, unknown> | undefined,
): AutonomyMemoryInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return {
    strategies: asRecordArray(value.strategies).map((strategy) => ({
      id: typeof strategy.id === "string" ? strategy.id : undefined,
      label: sanitizeMemoryText(strategy.label, "strategy recall"),
      status: normalizeMemoryStatus(strategy.status),
      topic: sanitizeTopic(strategy.topic, "strategy topic"),
      style: normalizeStyle(strategy.style),
      confidence: Math.max(0, Math.min(1, safeNumber(strategy.confidence, 0))),
      lastSeenAt:
        typeof strategy.lastSeenAt === "string" ? strategy.lastSeenAt : undefined,
      lesson: sanitizeMemoryText(strategy.lesson, "strategy lesson"),
    })),
    interactions: asRecordArray(value.interactions).map((interaction) => ({
      id: typeof interaction.id === "string" ? interaction.id : undefined,
      platform: sanitizeMemoryText(interaction.platform, "unknown platform"),
      intent: sanitizeMemoryText(interaction.intent, "unknown intent"),
      sentiment: sanitizeMemoryText(interaction.sentiment, "neutral"),
      topic: sanitizeTopic(interaction.topic, "interaction topic"),
      outcome: sanitizeMemoryText(interaction.outcome, "observed"),
      occurredAt:
        typeof interaction.occurredAt === "string"
          ? interaction.occurredAt
          : undefined,
      summary: sanitizeMemoryText(interaction.summary, "interaction summary"),
    })),
    events: asRecordArray(value.events).map((event) => ({
      id: typeof event.id === "string" ? event.id : undefined,
      type: sanitizeMemoryText(event.type, "event"),
      severity: normalizeMemorySeverity(event.severity),
      topic: sanitizeTopic(event.topic, "event topic"),
      occurredAt: typeof event.occurredAt === "string" ? event.occurredAt : undefined,
      summary: sanitizeMemoryText(event.summary, "event summary"),
    })),
  };
}

function latestFirstByTime<T extends { lastSeenAt?: string; occurredAt?: string }>(
  items: T[],
): T[] {
  return [...items].sort(
    (a, b) =>
      timeFrom(b.lastSeenAt ?? b.occurredAt) -
      timeFrom(a.lastSeenAt ?? a.occurredAt),
  );
}

function clampPercent(value: unknown): number {
  return (
    Math.round(Math.max(-100, Math.min(100, safeNumber(value, 0))) * 100) / 100
  );
}

function normalizeMarketOutcome(value: unknown): MarketSignalOutcome {
  return value === "BUY" ||
    value === "CAUTION" ||
    value === "BLOCK" ||
    value === "AVOID"
    ? value
    : "CAUTION";
}

function normalizeMarketSignal(
  value: Record<string, unknown>,
): MarketSignalInput {
  const riskProfile =
    value.riskProfile &&
    typeof value.riskProfile === "object" &&
    !Array.isArray(value.riskProfile)
      ? (value.riskProfile as Record<string, unknown>)
      : undefined;
  const pairCandidate =
    typeof value.pair === "string" && value.pair.trim().length > 0
      ? value.pair
      : typeof value.tokenAddress === "string"
        ? value.tokenAddress
        : undefined;
  const safetyScoreRaw = safeNumber(
    value.safetyScore,
    safeNumber(riskProfile?.safetyScore, 0),
  );
  const liquidityEthRaw = safeNumber(
    value.liquidityEth,
    safeNumber(value.initialLiquidityEth, 0),
  );
  const explicitContractFlags = Array.isArray(value.contractFlags)
    ? (value.contractFlags as unknown[])
    : [];
  const derivedContractFlags =
    explicitContractFlags.length === 0 && Array.isArray(riskProfile?.flags)
      ? (riskProfile!.flags as unknown[])
          .filter(
            (flag): flag is Record<string, unknown> =>
              typeof flag === "object" && flag !== null && !Array.isArray(flag),
          )
          .filter((flag) => flag.detected !== false)
          .map((flag) =>
            typeof flag.id === "string"
              ? flag.id
              : typeof flag.description === "string"
                ? flag.description
                : "",
          )
      : [];
  const contractFlagsSource =
    explicitContractFlags.length > 0
      ? explicitContractFlags
      : derivedContractFlags;
  return {
    pair: pairCandidate ? pairCandidate.slice(0, 40) : undefined,
    outcome: normalizeMarketOutcome(
      value.outcome ?? riskProfile?.recommendation,
    ),
    safetyScore: clampInteger(safetyScoreRaw, 0, 100),
    riskScore: clampInteger(safeNumber(value.riskScore, 0), 0, 100),
    liquidityEth: Math.round(Math.max(0, liquidityEthRaw) * 100) / 100,
    thesis:
      typeof value.thesis === "string" ? value.thesis.slice(0, 180) : undefined,
    contractFlags: contractFlagsSource
      .filter(
        (flag): flag is string =>
          typeof flag === "string" && flag.trim().length > 0,
      )
      .map((flag) => flag.trim().slice(0, 40))
      .slice(0, 5),
  };
}

function extractMarketNarrativeInput(
  env: Record<string, string | undefined>,
  tradingSignals: Record<string, unknown> | undefined,
): MarketNarrativeInput {
  const rawSignals = asRecordArray(tradingSignals?.signals).map(
    normalizeMarketSignal,
  );
  const explicitSummary =
    tradingSignals?.summary &&
    typeof tradingSignals.summary === "object" &&
    !Array.isArray(tradingSignals.summary)
      ? (tradingSignals.summary as Record<string, unknown>)
      : {};
  const buy = safeNumber(
    explicitSummary.buy,
    rawSignals.filter((signal) => signal.outcome === "BUY").length,
  );
  const caution = safeNumber(
    explicitSummary.caution,
    rawSignals.filter((signal) => signal.outcome === "CAUTION").length,
  );
  const block = safeNumber(
    explicitSummary.block,
    rawSignals.filter(
      (signal) => signal.outcome === "BLOCK" || signal.outcome === "AVOID",
    ).length,
  );
  const total = safeNumber(
    explicitSummary.total,
    rawSignals.length || buy + caution + block,
  );
  const averageSafetyScore = safeNumber(
    explicitSummary.averageSafetyScore,
    average(rawSignals.map((signal) => safeNumber(signal.safetyScore, 0))),
  );

  return {
    baseTvlChange24hPct: clampPercent(
      env.SOCIAL_MARKET_BASE_TVL_CHANGE_24H_PCT,
    ),
    devioPriceChange24hPct: clampPercent(
      env.SOCIAL_MARKET_DEVIO_PRICE_CHANGE_24H_PCT,
    ),
    tradingSignalSummary: {
      total,
      buy,
      caution,
      block,
      averageSafetyScore,
      invalidatedSignals: safeNumber(explicitSummary.invalidatedSignals, block),
    },
    topSignals: rawSignals.slice(0, 3),
  };
}

function extractScamDetectorInput(
  tradingSignals: Record<string, unknown> | undefined,
): CrossAgentScamDetectorInput | undefined {
  const raw = tradingSignals?.scamDetector;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const record = raw as Record<string, unknown>;
  const criticalFlags = Array.isArray(record.criticalFlags)
    ? record.criticalFlags
    : Array.isArray(record.flags)
      ? record.flags
      : [];

  return {
    verdict: normalizeMarketOutcome(record.verdict ?? record.recommendation),
    safetyScore: clampInteger(safeNumber(record.safetyScore, 0), 0, 100),
    criticalFlags: criticalFlags
      .filter(
        (flag): flag is string =>
          typeof flag === "string" && flag.trim().length > 0,
      )
      .map((flag) => publicSafeTopic(flag, "risk flag").slice(0, 40))
      .slice(0, 6),
    confidence: Math.round(Math.max(0, Math.min(1, safeNumber(record.confidence, 0))) * 100) / 100,
  };
}

function countSignalDrafts(queue: Record<string, unknown> | undefined): {
  pending: number;
  approved: number;
} {
  const items = asRecordArray(queue?.items);
  return {
    pending: items.filter((item) => item.status === "pending").length,
    approved: items.filter((item) => item.status === "approved").length,
  };
}

function extractLearningFromRuntimeMemory(
  performanceMemory: Record<string, unknown> | undefined,
): {
  learning: AutonomousLearningInput;
  averageEngagementScore: number;
} {
  const entries = asRecordArray(performanceMemory?.entries).map((entry) => ({
    id:
      typeof entry.id === "string"
        ? entry.id
        : `${entry.createdAt ?? "runtime"}`,
    topic: typeof entry.topic === "string" ? entry.topic : DEFAULT_TOPICS[0],
    style: normalizeStyle(entry.style),
    createdAt:
      typeof entry.createdAt === "string"
        ? entry.createdAt
        : new Date(0).toISOString(),
    metrics:
      entry.metrics &&
      typeof entry.metrics === "object" &&
      !Array.isArray(entry.metrics)
        ? (entry.metrics as Record<string, number>)
        : {},
  }));

  const insights = buildLearningInsights({
    updatedAt:
      typeof performanceMemory?.updatedAt === "string"
        ? performanceMemory.updatedAt
        : new Date(0).toISOString(),
    lastRefreshAt: null,
    lastLiveSyncAt: null,
    lastRefreshStatus: "fallback",
    entries: entries.map((entry) => ({
      ...entry,
      metrics: {
        impressions: Number(entry.metrics.impressions ?? 0),
        likes: Number(entry.metrics.likes ?? 0),
        shares: Number(entry.metrics.shares ?? 0),
        replies: Number(entry.metrics.replies ?? 0),
      },
    })),
  });

  return {
    learning: {
      leanStyles: insights.recommendations.leanStyles,
      leanTopics: insights.recommendations.leanTopics,
      avoidTopics: insights.recommendations.avoidTopics,
      reduceTopics: insights.recommendations.reduceTopics,
    },
    averageEngagementScore: average(
      entries.map((entry) => scorePerformanceMetrics(entry.metrics)),
    ),
  };
}

function coerceDate(input?: Date | string | number): Date {
  if (input instanceof Date) return new Date(input.getTime());
  if (typeof input === "string" || typeof input === "number")
    return new Date(input);
  return new Date();
}

function getLocalHour(date: Date, timezone: string): number {
  const formatter = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    hour12: false,
    timeZone: timezone,
  });
  const value = Number(formatter.format(date));
  if (!Number.isFinite(value)) return date.getUTCHours();
  return value === 24 ? 0 : value;
}

function resolveTimezone(timezone: string): {
  timezone: string;
  warning?: string;
} {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(
      new Date(0),
    );
    return { timezone };
  } catch {
    return {
      timezone: DEFAULT_TIMEZONE,
      warning: `Invalid timezone ${timezone}; falling back to ${DEFAULT_TIMEZONE}.`,
    };
  }
}

function clampMultiplier(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.round(Math.min(2, Math.max(0.1, value)) * 100) / 100;
}

function normalizeWindow(window: SleepWakeWindow): SleepWakeWindow | null {
  const startHour = Math.floor(window.startHour);
  const endHour = Math.floor(window.endHour);
  if (
    !window.id ||
    startHour < 0 ||
    startHour > 23 ||
    endHour < 0 ||
    endHour > 23
  ) {
    return null;
  }

  return {
    ...window,
    startHour,
    endHour,
    weight: clampMultiplier(window.weight),
  };
}

function windowContainsHour(window: SleepWakeWindow, hour: number): boolean {
  if (window.startHour === window.endHour) return true;
  if (window.startHour < window.endHour) {
    return hour >= window.startHour && hour < window.endHour;
  }
  return hour >= window.startHour || hour < window.endHour;
}

function intensityFromMultiplier(multiplier: number): PostingIntensity {
  if (multiplier >= 1.15) return "boost";
  if (multiplier <= 0.6) return "reduce";
  return "normal";
}

function stateFromMultiplier(multiplier: number): SleepWakeState {
  if (multiplier <= 0.6) return "sleep";
  if (multiplier < 1) return "maintenance";
  return "awake";
}

export function buildSleepWakeSchedule(
  input: SleepWakeInput = {},
): SleepWakeSchedule {
  const timezoneResult = resolveTimezone(input.timezone ?? DEFAULT_TIMEZONE);
  const timezone = timezoneResult.timezone;
  const date = coerceDate(input.now);
  const safeDate = new Date(
    Number.isNaN(date.getTime()) ? Date.now() : date.getTime(),
  );
  const localHour = getLocalHour(safeDate, timezone);
  const windows = (
    input.windows?.length ? input.windows : DEFAULT_SLEEP_WAKE_WINDOWS
  )
    .map(normalizeWindow)
    .filter(Boolean) as SleepWakeWindow[];
  const currentWindow =
    windows.find((window) => windowContainsHour(window, localHour)) ?? null;
  const recommendedDraftMultiplier = clampMultiplier(
    currentWindow?.weight ?? 1,
  );
  const postingIntensity = intensityFromMultiplier(recommendedDraftMultiplier);
  const state = stateFromMultiplier(recommendedDraftMultiplier);
  const windowName =
    currentWindow?.label ?? currentWindow?.id ?? "default neutral window";
  const recommendation =
    postingIntensity === "boost"
      ? `Boost draft preparation during ${windowName}; this is a high-signal audience window.`
      : postingIntensity === "reduce"
        ? `Reduce posting during ${windowName}; keep work to drafts, monitoring, and review.`
        : `Maintain normal posting prep during ${windowName}; avoid forcing extra cadence.`;
  const constraints = [
    "Sleep/wake schedule is advisory only; no direct platform write is performed.",
    "Advisory schedule intensity may prioritize drafts/reviews, but never bypasses social approval gates.",
  ];
  if (timezoneResult.warning) constraints.push(timezoneResult.warning);

  return {
    state,
    timezone,
    localHour,
    currentWindow,
    postingIntensity,
    recommendedDraftMultiplier,
    recommendation,
    constraints,
  };
}

export function buildAutonomyMemoryPlan(
  input: AutonomyMemoryPlanInput,
): AutonomyMemoryPlan {
  const date = coerceDate(input.now);
  const safeDate = new Date(
    Number.isNaN(date.getTime()) ? Date.now() : date.getTime(),
  );
  const memory = normalizeAutonomyMemoryInput(input.memory);
  const strategies = latestFirstByTime(memory.strategies ?? []);
  const interactions = latestFirstByTime(memory.interactions ?? []);
  const events = latestFirstByTime(memory.events ?? []);
  const strategyWins = strategies
    .filter((strategy) => strategy.status === "winning")
    .map((strategy) => strategy.label ?? strategy.topic ?? "winning strategy")
    .slice(0, 3);
  const strategyRisks = strategies
    .filter(
      (strategy) =>
        strategy.status === "fatigued" || strategy.status === "blocked",
    )
    .map((strategy) => strategy.label ?? strategy.topic ?? "strategy risk")
    .slice(0, 3);
  const interactionOpportunities = interactions
    .filter((interaction) =>
      /collab|praise|question|alpha_request|queued|review/i.test(
        `${interaction.intent ?? ""} ${interaction.outcome ?? ""}`,
      ),
    )
    .filter(
      (interaction) =>
        !/risk|escalated|sensitive|credential/i.test(
          `${interaction.intent ?? ""} ${interaction.outcome ?? ""} ${interaction.topic ?? ""}`,
        ),
    )
    .map(
      (interaction) =>
        `${interaction.platform ?? "platform"}: ${interaction.topic ?? interaction.summary ?? "follow-up"}`,
    )
    .slice(0, 3);
  const riskEvents = events
    .filter(
      (event) =>
        event.severity === "high" ||
        /risk|policy|market|security|scam/i.test(
          `${event.type ?? ""} ${event.topic ?? ""} ${event.summary ?? ""}`,
        ),
    )
    .map((event) => `${event.severity ?? "low"}: ${event.topic ?? event.type ?? "event"}`)
    .slice(0, 5);
  const recentEvents = events
    .map((event) => `${event.type ?? "event"}: ${event.topic ?? event.summary ?? "recent event"}`)
    .slice(0, 5);
  const status: AutonomyMemoryStatus = input.safety.killSwitchActive
    ? "paused"
    : "active";
  const recommendations = [
    strategyWins[0]
      ? `Re-use remembered winning strategy: ${strategyWins[0]}.`
      : "Collect more strategy receipts before changing the mix.",
    interactionOpportunities[0]
      ? `Prioritize remembered interaction opportunity: ${interactionOpportunities[0]}.`
      : "Keep interaction memory in review mode until a safe opportunity appears.",
    riskEvents[0]
      ? `Respect remembered risk/event context: ${riskEvents[0]}.`
      : "No major remembered risk event is active; keep default safety gates.",
  ];
  const constraints = [
    "Autonomy memory recall is advisory only; no direct platform write is performed.",
    "Memory inputs are sanitized before prompt/context use and must not keep sensitive credential details or private identifiers.",
    "Remembered interactions/events can route work to review, but never bypass live-post, trade, wallet, or provider gates.",
  ];
  if (status === "paused") {
    constraints.unshift(
      "Kill switch is active — memory recall may inform observation only.",
    );
  }

  return {
    generatedAt: safeDate.toISOString(),
    status,
    recall: {
      strategyWins,
      strategyRisks,
      interactionOpportunities,
      riskEvents,
      recentEvents,
    },
    recommendations,
    constraints,
  };
}

function clampInteger(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.ceil(value)));
}

function positiveNumber(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function uniqueStrings(
  values: Array<string | null | undefined>,
  fallback: string[],
): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const value of values) {
    const clean = value?.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push(clean.slice(0, 80));
  }

  return normalized.length ? normalized : fallback;
}

function uniqueStyles(
  values: Array<ContentStyle | null | undefined>,
): ContentStyle[] {
  const seen = new Set<ContentStyle>();
  const normalized: ContentStyle[] = [];

  for (const value of values) {
    if (!value || seen.has(value)) continue;
    seen.add(value);
    normalized.push(value);
  }

  return normalized.length ? normalized : [...DEFAULT_STYLES];
}

function resolveAutonomyTier(safety: AutonomousSafetyInput): AutonomyTier {
  if (safety.killSwitchActive) return "observer";
  if (!safety.livePostingEnabled || safety.dryRun) return "review_first";
  return "controlled_live";
}

function livePostingAllowed(safety: AutonomousSafetyInput): boolean {
  return Boolean(
    safety.livePostingEnabled && !safety.dryRun && !safety.killSwitchActive,
  );
}

function buildConstraints(
  safety: AutonomousSafetyInput,
  sleepWake?: SleepWakeSchedule,
): string[] {
  const constraints = [
    "All goals are advisory strategy outputs until an admin-approved runtime executes them.",
    "Never couple social approval to trade execution or wallet transfer behavior.",
  ];

  if (safety.killSwitchActive) {
    constraints.unshift(
      "Kill switch is active — pause posting/reply goals and observe only.",
    );
  }

  if (safety.dryRun || !safety.livePostingEnabled) {
    constraints.push(
      "Live posting is disabled — route output to draft/review queues only.",
    );
  }

  if (!safety.liveTradingEnabled) {
    constraints.push(
      "Live trading is disabled — trading signals may inform drafts only.",
    );
  }

  if (sleepWake) {
    constraints.push(
      ...sleepWake.constraints.map((constraint) => `Sleep/wake: ${constraint}`),
    );
  }

  return constraints;
}

function buildContentFocus(
  learning?: AutonomousLearningInput,
): AutonomousContentFocus {
  return {
    primaryStyles: uniqueStyles(learning?.leanStyles ?? []),
    primaryTopics: uniqueStrings(learning?.leanTopics ?? [], DEFAULT_TOPICS),
    avoidTopics: uniqueStrings(learning?.avoidTopics ?? [], []),
    reduceTopics: uniqueStrings(learning?.reduceTopics ?? [], []),
  };
}

function buildDailyGrowthGoal(
  metrics: AutonomousMetricsInput,
  liveAllowed: boolean,
  sleepWake?: SleepWakeSchedule,
): AutonomousGoal {
  const followerGap = positiveNumber(
    metrics.followerTarget - metrics.followers,
  );
  const weeklyPostGap = positiveNumber(
    metrics.weeklyPostTarget - metrics.weeklyPostCount,
  );
  const baseTargetCount = clampInteger(
    Math.max(weeklyPostGap / 7, followerGap / 150),
    MIN_DAILY_REVIEW_DRAFTS,
    MAX_DAILY_REVIEW_DRAFTS,
  );
  const isSleepReduction = sleepWake?.postingIntensity === "reduce";
  const targetCount = isSleepReduction
    ? clampInteger(
        baseTargetCount * (sleepWake?.recommendedDraftMultiplier ?? 1),
        MIN_DAILY_REVIEW_DRAFTS,
        MAX_DAILY_REVIEW_DRAFTS,
      )
    : baseTargetCount;
  const action: AutonomousGoalAction =
    liveAllowed && !isSleepReduction ? "publish_live" : "draft_review";

  return {
    id: "daily-growth-posts",
    horizon: "daily",
    label: "Draft growth-focused social posts",
    targetCount,
    currentCount: 0,
    priority: followerGap > 250 || weeklyPostGap > 7 ? "high" : "medium",
    action,
    rationale: `Follower gap ${followerGap}; weekly post gap ${weeklyPostGap}.`,
    safetyGate: isSleepReduction
      ? "sleep/wake reduction gate: draft/review only during low-engagement window"
      : liveAllowed
        ? "controlled live posting gate enabled"
        : "review-first gate: no autonomous live post",
  };
}

function buildWeeklyCadenceGoal(
  metrics: AutonomousMetricsInput,
): AutonomousGoal {
  return {
    id: "weekly-cadence",
    horizon: "weekly",
    label: "Hit weekly content cadence target",
    targetCount: clampInteger(metrics.weeklyPostTarget, 1, 100),
    currentCount: clampInteger(metrics.weeklyPostCount, 0, 100),
    priority:
      metrics.weeklyPostCount < metrics.weeklyPostTarget ? "high" : "low",
    action: "strategy_adjustment",
    rationale: `Weekly cadence is ${metrics.weeklyPostCount}/${metrics.weeklyPostTarget}.`,
    safetyGate: "strategy-only goal; no direct platform write",
  };
}

function buildSelfHealingGoal(
  metrics: AutonomousMetricsInput,
): AutonomousGoal | null {
  const engagementGap = positiveNumber(
    metrics.engagementTarget - metrics.averageEngagementScore,
  );
  const engagementRatio =
    metrics.engagementTarget > 0
      ? metrics.averageEngagementScore / metrics.engagementTarget
      : 1;

  if (engagementGap <= 0 && engagementRatio >= 0.8) return null;

  return {
    id: "daily-self-heal-engagement",
    horizon: "daily",
    label: "Run engagement self-healing experiment",
    targetCount: engagementRatio < 0.5 ? 3 : 2,
    currentCount: 0,
    priority: engagementRatio < 0.5 ? "high" : "medium",
    action: "strategy_adjustment",
    rationale: `Average engagement score ${metrics.averageEngagementScore} is below target ${metrics.engagementTarget}.`,
    safetyGate: "adjust topics/styles only; no live write required",
  };
}

function buildReplyGoal(
  metrics: AutonomousMetricsInput,
): AutonomousGoal | null {
  const replyLoad = positiveNumber(metrics.replyBacklog || metrics.mentions24h);
  if (replyLoad <= 0) return null;

  return {
    id: "daily-reply-review",
    horizon: "daily",
    label: "Review safe mention replies",
    targetCount: clampInteger(replyLoad, 1, 10),
    currentCount: 0,
    priority: replyLoad >= 5 ? "high" : "medium",
    action: "reply_review",
    rationale: `${metrics.mentions24h} mentions in 24h with ${metrics.replyBacklog} replies in backlog.`,
    safetyGate:
      "safe-only replies must stay in human/admin review unless separately approved",
  };
}

function buildSignalDraftGoal(
  metrics: AutonomousMetricsInput,
): AutonomousGoal | null {
  const pending = positiveNumber(metrics.pendingSignalDrafts);
  const approved = positiveNumber(metrics.approvedSignalDrafts);
  if (pending + approved <= 0) return null;

  return {
    id: "daily-signal-draft-review",
    horizon: "daily",
    label: "Review signal-to-post drafts",
    targetCount: clampInteger(pending + approved, 1, 8),
    currentCount: approved,
    priority: pending >= 3 ? "high" : "medium",
    action: "draft_review",
    rationale: `${pending} pending signal drafts and ${approved} approved drafts need admin attention.`,
    safetyGate:
      "signal approval is not publication and never triggers trade execution",
  };
}

function publicSafeTopic(value: unknown, fallback = DEFAULT_TOPICS[0]): string {
  const topic = typeof value === "string" ? value.trim() : "";
  if (!topic) return fallback;
  if (/private\s*key|secret|token|password|approve execution/i.test(topic)) {
    return "redacted unsafe topic";
  }
  return topic.slice(0, 80);
}

function normalizeSelfHealingEntry(
  entry: SelfHealingPerformanceEntryInput,
  index: number,
): {
  id: string;
  topic: string;
  style: ContentStyle;
  createdAt: string;
  metrics: PerformanceMetrics;
} {
  return {
    id: entry.id ?? `self-healing-${index}`,
    topic: publicSafeTopic(entry.topic),
    style: normalizeStyle(entry.style),
    createdAt: entry.createdAt ?? new Date(0).toISOString(),
    metrics: {
      impressions: safeNumber(entry.metrics?.impressions, 0),
      likes: safeNumber(entry.metrics?.likes, 0),
      shares: safeNumber(entry.metrics?.shares, 0),
      replies: safeNumber(entry.metrics?.replies, 0),
    },
  };
}

function summarizeWeakStyles(
  entries: Array<{ style: ContentStyle; metrics: PerformanceMetrics }>,
  engagementTarget: number,
): ContentStyle[] {
  const grouped = new Map<ContentStyle, { totalScore: number; sampleSize: number }>();
  for (const entry of entries) {
    const current = grouped.get(entry.style) ?? { totalScore: 0, sampleSize: 0 };
    current.totalScore += scorePerformanceMetrics(entry.metrics);
    current.sampleSize += 1;
    grouped.set(entry.style, current);
  }

  const weakThreshold = Math.max(1, engagementTarget * 0.5);
  return Array.from(grouped.entries())
    .map(([style, summary]) => ({
      style,
      averageScore: summary.totalScore / Math.max(1, summary.sampleSize),
      sampleSize: summary.sampleSize,
    }))
    .filter((summary) => summary.averageScore < weakThreshold)
    .sort(
      (a, b) => a.averageScore - b.averageScore || b.sampleSize - a.sampleSize,
    )
    .map((summary) => summary.style)
    .slice(0, 2);
}

export function buildSelfHealingStrategyPlan(
  input: SelfHealingStrategyPlanInput,
): SelfHealingStrategyPlan {
  const date = coerceDate(input.now);
  const safeDate = new Date(
    Number.isNaN(date.getTime()) ? Date.now() : date.getTime(),
  );
  const baseConstraints = [
    "Self-healing output is advisory strategy only.",
    "Keep changes in review queues; no autonomous live write is performed.",
    "Strategy adjustments may change topics/styles only and must stay in review gates without bypassing social approval.",
  ];

  if (input.safety.killSwitchActive) {
    return {
      generatedAt: safeDate.toISOString(),
      status: "paused",
      severity: "paused",
      summary: "Self-healing strategy paused by kill switch; observe only.",
      triggers: [],
      promotedTopics: [],
      promotedStyles: [],
      reducedTopics: [],
      reducedStyles: [],
      actions: [],
      constraints: [
        "Kill switch is active — pause self-healing adjustments until admin review clears it.",
        ...baseConstraints,
      ],
    };
  }

  const entries = (input.performanceMemory?.entries ?? []).map(
    normalizeSelfHealingEntry,
  );
  const insights = buildLearningInsights({
    updatedAt: safeDate.toISOString(),
    lastRefreshAt: null,
    lastLiveSyncAt: null,
    lastRefreshStatus: "fallback",
    entries,
  });
  const engagementTarget = Math.max(0, input.metrics.engagementTarget);
  const engagementScore = Math.max(0, input.metrics.averageEngagementScore);
  const engagementRatio = engagementTarget > 0 ? engagementScore / engagementTarget : 1;
  const engagementGap = positiveNumber(engagementTarget - engagementScore);
  const triggers: SelfHealingTrigger[] = [];

  if (engagementTarget > 0 && engagementRatio < 0.8) {
    triggers.push({
      id: "engagement-decline",
      label: "Engagement decline",
      severity: engagementRatio < 0.5 ? "critical" : "watch",
      value: Math.round(engagementRatio * 100) / 100,
      rationale: `Average engagement score ${engagementScore} trails target ${engagementTarget} by ${engagementGap}.`,
    });
  }

  const status: SelfHealingStrategyStatus = triggers.length ? "active" : "stable";
  const severity: SelfHealingSeverity = triggers.some(
    (trigger) => trigger.severity === "critical",
  )
    ? "critical"
    : triggers.length
      ? "watch"
      : "none";
  const reducedTopics =
    status === "active"
      ? uniqueStrings(
          [
            ...insights.recommendations.avoidTopics,
            ...insights.recommendations.reduceTopics,
          ],
          [],
        )
      : [];
  const reducedTopicKeys = new Set(reducedTopics.map((topic) => topic.toLowerCase()));
  const reducedStyles =
    status === "active" ? summarizeWeakStyles(entries, engagementTarget) : [];
  const reducedStyleSet = new Set(reducedStyles);
  const promotedTopics = insights.recommendations.leanTopics
    .filter((topic) => !reducedTopicKeys.has(topic.toLowerCase()))
    .slice(0, 3);
  const promotedStyles = insights.recommendations.leanStyles
    .filter((style) => !reducedStyleSet.has(style))
    .slice(0, 3);
  const actions: SelfHealingStrategyAction[] =
    status === "active"
      ? [
          {
            id: "rotate-content-mix",
            action: "strategy_adjustment",
            rationale: `Rotate away from ${[
              ...reducedTopics,
              ...reducedStyles,
            ].join(" + ") || "low-signal content"} and test ${[
              ...promotedTopics,
              ...promotedStyles,
            ].join(" + ") || "fresh Base builder angles"}.`,
            safetyGate: "review-first strategy gate; no autonomous live write",
          },
          {
            id: "measure-next-cycle",
            action: "monitor",
            rationale:
              "Compare the next posting cycle against the engagement target before escalating further.",
            safetyGate: "metrics-only observation gate",
          },
        ]
      : [
          {
            id: "maintain-current-mix",
            action: "monitor",
            rationale:
              "Engagement is stable; keep collecting receipts before changing strategy.",
            safetyGate: "metrics-only observation gate",
          },
        ];

  return {
    generatedAt: safeDate.toISOString(),
    status,
    severity,
    summary:
      status === "active"
        ? `Self-healing active: engagement ratio ${Math.round(engagementRatio * 100)}% of target.`
        : "Self-healing stable: no engagement decline trigger crossed threshold.",
    triggers,
    promotedTopics,
    promotedStyles,
    reducedTopics,
    reducedStyles,
    actions,
    constraints: baseConstraints,
  };
}

function buildMarketTriggers(
  market: MarketNarrativeInput,
): MarketNarrativeTrigger[] {
  const summary = market.tradingSignalSummary ?? {};
  const triggers: MarketNarrativeTrigger[] = [];
  const baseTvl = clampPercent(market.baseTvlChange24hPct);
  const devioPrice = clampPercent(market.devioPriceChange24hPct);
  const buy = positiveNumber(safeNumber(summary.buy, 0));
  const block = positiveNumber(safeNumber(summary.block, 0));
  const invalidated = positiveNumber(
    safeNumber(summary.invalidatedSignals, block),
  );
  const totalSignals = positiveNumber(
    safeNumber(
      summary.total,
      buy + block + positiveNumber(safeNumber(summary.caution, 0)),
    ),
  );
  const hasAverageSafety = typeof summary.averageSafetyScore !== "undefined";
  const averageSafetyRaw = safeNumber(summary.averageSafetyScore, 0);
  const averageSafety = Number.isFinite(averageSafetyRaw)
    ? Math.min(100, Math.max(0, Math.round(averageSafetyRaw)))
    : 0;

  if (baseTvl >= 5) {
    triggers.push({
      id: "base-tvl-breakout",
      label: "Base TVL breakout",
      severity: baseTvl >= 10 ? "high" : "medium",
      value: baseTvl,
      rationale: `Base TVL is up ${baseTvl}% in 24h; translate the market move into builder-facing x402/Base narrative.`,
    });
  }

  if (devioPrice >= 10) {
    triggers.push({
      id: "devio-price-breakout",
      label: "$DEVIO price acceleration",
      severity: devioPrice >= 20 ? "high" : "medium",
      value: devioPrice,
      rationale: `$DEVIO is up ${devioPrice}% in 24h; keep commentary educational and avoid buy/sell instructions.`,
    });
  }

  if (devioPrice <= -10 || baseTvl <= -5) {
    triggers.push({
      id: "market-cooldown",
      label: "Market cooldown",
      severity: devioPrice <= -20 || baseTvl <= -10 ? "high" : "medium",
      value: Math.min(devioPrice, baseTvl),
      rationale:
        "Market momentum cooled; prefer calm safety education over hype.",
    });
  }

  if (buy >= 3 && averageSafety >= 70) {
    triggers.push({
      id: "safe-signal-cluster",
      label: "Safe scanner signal cluster",
      severity: buy >= 5 ? "high" : "medium",
      value: buy,
      rationale: `${buy} BUY scanner signals with ${averageSafety}/100 average safety score can support an advisory market-watch draft.`,
    });
  }

  if (
    block >= 3 ||
    invalidated >= 3 ||
    (hasAverageSafety && totalSignals > 0 && averageSafety < 45)
  ) {
    triggers.push({
      id: "risk-filter-spike",
      label: "Risk filter spike",
      severity: block >= 5 || averageSafety < 35 ? "high" : "medium",
      value: Math.max(block, invalidated, 100 - averageSafety),
      rationale: `${block} blocked signals / ${invalidated} invalidated signals; shift narrative toward scam education and scanner discipline.`,
    });
  }

  if (triggers.length === 0) {
    triggers.push({
      id: "market-neutral-watch",
      label: "Neutral market watch",
      severity: "low",
      value: 0,
      rationale:
        "No breakout or risk-spike trigger crossed threshold; maintain steady builder education.",
    });
  }

  return triggers;
}

function resolveMarketPosture(
  safety: AutonomousSafetyInput,
  triggers: MarketNarrativeTrigger[],
): MarketNarrativePosture {
  if (safety.killSwitchActive) return "observe";
  if (
    triggers.some(
      (trigger) =>
        trigger.id === "risk-filter-spike" || trigger.id === "market-cooldown",
    )
  ) {
    return "risk_off";
  }
  if (
    triggers.some(
      (trigger) =>
        trigger.id === "base-tvl-breakout" ||
        trigger.id === "devio-price-breakout" ||
        trigger.id === "safe-signal-cluster",
    )
  ) {
    return "risk_on";
  }
  return "mixed";
}

function buildMarketNarrativeFocus(
  posture: MarketNarrativePosture,
  triggers: MarketNarrativeTrigger[],
): MarketNarrativeFocus {
  if (posture === "observe") {
    return {
      topic: "Market monitoring paused by safety controls",
      style: "community",
      angle:
        "Acknowledge the kill switch and keep market work read-only until admin review clears it.",
    };
  }

  if (posture === "risk_off") {
    return {
      topic: "Base safety and scam-risk education",
      style: "scam-alert",
      angle:
        "Explain what the scanner blocked, why low-liquidity/owner-risk flags matter, and how builders avoid getting clipped.",
    };
  }

  if (posture === "risk_on") {
    const hasBase = triggers.some(
      (trigger) => trigger.id === "base-tvl-breakout",
    );
    return {
      topic: hasBase
        ? "Base TVL momentum and x402 builder flow"
        : "Safe Base scanner momentum",
      style: "alpha",
      angle:
        "Tie Base growth, x402 usage, and $DEVIO infrastructure into a calm NFA builder narrative.",
    };
  }

  return {
    topic: "Base market watch for builders",
    style: "community",
    angle:
      "Keep the timeline informed without forcing a bullish or bearish call.",
  };
}

function buildMarketDrafts(
  posture: MarketNarrativePosture,
  market: MarketNarrativeInput,
  focus: MarketNarrativeFocus,
  triggers: MarketNarrativeTrigger[],
): MarketNarrativeDraft[] {
  if (posture === "observe") return [];

  const topSignal = market.topSignals?.[0];
  const summary = market.tradingSignalSummary ?? {};
  const gate =
    "review-first advisory draft; no trade execution and no autonomous platform write";

  if (posture === "risk_off") {
    const blocked = positiveNumber(safeNumber(summary.block, 0));
    const invalidated = positiveNumber(
      safeNumber(summary.invalidatedSignals, 0),
    );
    const flags = topSignal?.contractFlags?.length
      ? topSignal.contractFlags.join(" + ")
      : "risk filters";
    const hasBlockTrigger =
      blocked > 0 &&
      triggers.some((trigger) => trigger.id === "risk-filter-spike");
    const hasCooldownTrigger = triggers.some(
      (trigger) => trigger.id === "market-cooldown",
    );
    const hasInvalidationTrigger =
      invalidated > 0 &&
      triggers.some((trigger) => trigger.id === "risk-filter-spike");

    let text: string;
    if (hasBlockTrigger) {
      text = `Scanner blocked ${blocked} sketch signals today. ${flags} is exactly why Base builders need safety rails before chasing candles. Learn the pattern, protect the bag. NFA.`;
    } else if (hasCooldownTrigger) {
      const baseTvl = clampPercent(market.baseTvlChange24hPct);
      const devioPrice = clampPercent(market.devioPriceChange24hPct);
      text = `Market cooled off: TVL ${baseTvl >= 0 ? "+" : ""}${baseTvl}% / $DEVIO ${devioPrice >= 0 ? "+" : ""}${devioPrice}% over 24h. Calm beats hype — keep building, keep verifying, keep safety rails on. NFA.`;
    } else if (hasInvalidationTrigger) {
      text = `Scanner invalidated ${invalidated} watchlist signals today. ${flags} is why disciplined Base builders wait for clean setups instead of forcing trades. NFA.`;
    } else {
      text = `Risk filters are loud today — average safety score dropped under the line. Builder move: pause, verify, and keep every market take advisory. NFA.`;
    }

    return [
      {
        id: "market-risk-education-draft",
        action: "draft_review",
        safetyGate: gate,
        text,
      },
    ];
  }

  if (posture === "risk_on") {
    const baseTvl = clampPercent(market.baseTvlChange24hPct);
    const devioPrice = clampPercent(market.devioPriceChange24hPct);
    const signalPhrase = topSignal?.pair
      ? ` Cleanest watchlist signal: ${topSignal.pair} at ${topSignal.safetyScore ?? 0}/100 safety.`
      : " Scanner stays in paper/review mode.";
    return [
      {
        id: "market-growth-draft",
        action: "draft_review",
        safetyGate: gate,
        text: `Base momentum check: TVL ${baseTvl >= 0 ? "+" : ""}${baseTvl}% / $DEVIO ${devioPrice >= 0 ? "+" : ""}${devioPrice}% over 24h. x402 agents turn attention into useful paid rails, not blind calls.${signalPhrase} NFA.`,
      },
    ];
  }

  return [
    {
      id: "market-neutral-builder-draft",
      action: "draft_review",
      safetyGate: gate,
      text: `${focus.topic}: no breakout trigger crossed the line, so the edge is discipline — build, scan, verify, and keep every market take advisory. NFA.`,
    },
  ];
}

export function buildMarketNarrativePlan(
  input: MarketNarrativePlanInput,
): MarketNarrativePlan {
  const date = coerceDate(input.now);
  const safeDate = new Date(
    Number.isNaN(date.getTime()) ? Date.now() : date.getTime(),
  );
  const safety = input.safety;
  const market = input.market ?? {};
  const triggers = buildMarketTriggers(market);
  const posture = resolveMarketPosture(safety, triggers);
  const status: AutonomousPlanStatus = safety.killSwitchActive
    ? "paused"
    : "active";
  const primaryNarrative = buildMarketNarrativeFocus(posture, triggers);
  const recommendedDrafts = buildMarketDrafts(
    posture,
    market,
    primaryNarrative,
    triggers,
  );
  const constraints = [
    "Market narrative output is advisory strategy only.",
    "Review gates remain required before any social platform write.",
    "No trade execution, wallet transfer, or buy/sell instruction may come from a market narrative.",
  ];

  if (safety.killSwitchActive) {
    constraints.unshift(
      "Kill switch is active — observe market conditions only until admin review clears it.",
    );
  }
  if (safety.dryRun || !safety.livePostingEnabled) {
    constraints.push(
      "Social live posting is disabled or dry-run — keep market copy in draft review.",
    );
  }
  if (!safety.liveTradingEnabled) {
    constraints.push(
      "Live trading is disabled — scanner signals may inform copy only, with no trade path.",
    );
  }

  return {
    generatedAt: safeDate.toISOString(),
    status,
    posture,
    summary:
      status === "paused"
        ? "Market narrative paused by kill switch; monitoring only."
        : `${posture} narrative from ${triggers.map((trigger) => trigger.label).join(" + ")}.`,
    safety: {
      dryRun: safety.dryRun,
      livePostingAllowed: livePostingAllowed(safety),
      liveTradingAllowed: Boolean(
        safety.liveTradingEnabled && !safety.killSwitchActive,
      ),
      killSwitchActive: safety.killSwitchActive,
    },
    triggers,
    primaryNarrative,
    recommendedDrafts,
    constraints,
  };
}

export function buildMarketNarrativePromptContext(
  plan: MarketNarrativePlan,
): string {
  const drafts = plan.recommendedDrafts.length
    ? plan.recommendedDrafts
        .map((draft) => `- ${draft.id}: ${draft.text} [${draft.safetyGate}]`)
        .join("\n")
    : "- none while paused";

  return [
    `Market narrative status: ${plan.status}`,
    `Market posture: ${plan.posture}`,
    `Primary topic: ${plan.primaryNarrative.topic}`,
    `Primary style: ${plan.primaryNarrative.style}`,
    `Narrative angle: ${plan.primaryNarrative.angle}`,
    `Live posting allowed: ${plan.safety.livePostingAllowed}`,
    `Live trading allowed: ${plan.safety.liveTradingAllowed}`,
    "Triggers:",
    ...plan.triggers.map(
      (trigger) =>
        `- [${trigger.severity}] ${trigger.label}: ${trigger.rationale}`,
    ),
    "Recommended market drafts:",
    drafts,
    "Constraints:",
    ...plan.constraints.map((constraint) => `- ${constraint}`),
  ].join("\n");
}

function stanceFromScamDetector(
  scamDetector?: CrossAgentScamDetectorInput,
): CrossAgentStance {
  const verdict = normalizeMarketOutcome(scamDetector?.verdict);
  const score = clampInteger(safeNumber(scamDetector?.safetyScore, 0), 0, 100);
  const flags = scamDetector?.criticalFlags?.length ?? 0;
  if (verdict === "BLOCK" || verdict === "AVOID" || score < 40 || flags > 0) {
    return "block";
  }
  if (verdict === "CAUTION" || score < 70) return "caution";
  return "promote";
}

function stanceFromMarket(market?: MarketNarrativeInput): CrossAgentStance {
  const summary = market?.tradingSignalSummary ?? {};
  const buy = positiveNumber(safeNumber(summary.buy, 0));
  const block = positiveNumber(safeNumber(summary.block, 0));
  const avgSafety = clampInteger(safeNumber(summary.averageSafetyScore, 0), 0, 100);
  if (block > buy || avgSafety < 45) return "block";
  if (buy > 0 && avgSafety >= 70) return "promote";
  if (buy > 0 || block > 0) return "caution";
  return "observe";
}

function resolveCrossAgentConsensus(
  safety: AutonomousSafetyInput,
  participants: CrossAgentParticipant[],
  market?: MarketNarrativeInput,
): CrossAgentConsensus {
  if (safety.killSwitchActive) return "observe";
  if (participants.some((participant) => participant.stance === "block")) {
    return "risk_escalation";
  }

  const summary = market?.tradingSignalSummary ?? {};
  const buy = positiveNumber(safeNumber(summary.buy, 0));
  const avgSafety = clampInteger(safeNumber(summary.averageSafetyScore, 0), 0, 100);
  const scamPromotes = participants.some(
    (participant) =>
      participant.agent === "scam_detector" && participant.stance === "promote",
  );

  if (buy > 0 && avgSafety >= 80 && scamPromotes && safety.liveTradingEnabled) {
    return "growth_watch";
  }
  if (buy > 0 || avgSafety >= 65) return "market_watch";
  return "observe";
}

function buildCrossAgentSharedContext(
  input: CrossAgentNegotiationPlanInput,
): string[] {
  const summary = input.market?.tradingSignalSummary ?? {};
  const topSignal = input.market?.topSignals?.[0];
  const scamFlags = uniqueStrings(input.scamDetector?.criticalFlags ?? [], []);
  const context = [
    `Social requested narrative: ${publicSafeTopic(input.social?.requestedNarrative, "Base builder safety")}`,
    `Social draft pressure: ${positiveNumber(safeNumber(input.social?.pendingDrafts, 0))} pending drafts; engagement gap ${positiveNumber(safeNumber(input.social?.engagementGap, 0))}.`,
    `Trading summary: ${positiveNumber(safeNumber(summary.buy, 0))} buy / ${positiveNumber(safeNumber(summary.caution, 0))} caution / ${positiveNumber(safeNumber(summary.block, 0))} block signals at ${clampInteger(safeNumber(summary.averageSafetyScore, 0), 0, 100)}/100 average safety.`,
    `Top signal: ${publicSafeTopic(topSignal?.pair, "none")} ${normalizeMarketOutcome(topSignal?.outcome)} at ${clampInteger(safeNumber(topSignal?.safetyScore, 0), 0, 100)}/100 safety with ${positiveNumber(safeNumber(topSignal?.liquidityEth, 0))} ETH liquidity.`,
    `Scam detector verdict: ${normalizeMarketOutcome(input.scamDetector?.verdict)} at ${clampInteger(safeNumber(input.scamDetector?.safetyScore, 0), 0, 100)}/100 safety; flags ${scamFlags.join(" + ") || "none"}.`,
  ];
  return context.map((item) => publicSafeTopic(item, "redacted context"));
}

function buildCrossAgentActions(
  consensus: CrossAgentConsensus,
): CrossAgentRecommendedAction[] {
  const reviewGate =
    "review-first advisory gate; no trade execution and no autonomous live write";
  if (consensus === "risk_escalation") {
    return [
      {
        owner: "social",
        action: "draft_review",
        priority: "high",
        rationale:
          "Convert the conflict into safety education instead of market hype.",
        safetyGate: reviewGate,
      },
      {
        owner: "trading",
        action: "monitor",
        priority: "high",
        rationale:
          "Pause execution pathways and keep the signal in paper/watch mode until risk review clears.",
        safetyGate: "no trade execution; monitor/review only",
      },
      {
        owner: "scam_detector",
        action: "monitor",
        priority: "high",
        rationale:
          "Surface blocking flags as shared context for social and trading agents.",
        safetyGate: "advisory risk review only; no autonomous write",
      },
    ];
  }

  if (consensus === "growth_watch") {
    return [
      {
        owner: "social",
        action: "draft_review",
        priority: "medium",
        rationale:
          "Draft a growth-watch recap that explains clean scanner context without calling a trade.",
        safetyGate: reviewGate,
      },
      {
        owner: "trading",
        action: "monitor",
        priority: "medium",
        rationale:
          "Keep watchlist telemetry flowing for strategy context only.",
        safetyGate: "no trade execution; monitor/review only",
      },
      {
        owner: "scam_detector",
        action: "monitor",
        priority: "medium",
        rationale:
          "Continue safety sampling before any future escalation.",
        safetyGate: "advisory risk review only; no autonomous write",
      },
    ];
  }

  if (consensus === "market_watch") {
    return [
      {
        owner: "social",
        action: "draft_review",
        priority: "medium",
        rationale:
          "Draft market-watch commentary with explicit safety caveats and NFA posture.",
        safetyGate: reviewGate,
      },
      {
        owner: "trading",
        action: "monitor",
        priority: "medium",
        rationale:
          "Keep signals in watch mode while scam detector confidence is not fully clean.",
        safetyGate: "no trade execution; monitor/review only",
      },
    ];
  }

  return [
    {
      owner: "social",
      action: "strategy_adjustment",
      priority: "low",
      rationale:
        "Hold narrative steady and wait for clearer social/trading/risk alignment.",
      safetyGate: "advisory strategy review only; no autonomous live write",
    },
  ];
}

export function buildCrossAgentNegotiationPlan(
  input: CrossAgentNegotiationPlanInput,
): CrossAgentNegotiationPlan {
  const date = coerceDate(input.now);
  const safeDate = new Date(
    Number.isNaN(date.getTime()) ? Date.now() : date.getTime(),
  );
  const marketStance = stanceFromMarket(input.market);
  const scamStance = stanceFromScamDetector(input.scamDetector);
  const socialPressure =
    positiveNumber(safeNumber(input.social?.pendingDrafts, 0)) > 0 ||
    positiveNumber(safeNumber(input.social?.engagementGap, 0)) > 0;
  const participants: CrossAgentParticipant[] = [
    {
      agent: "social",
      stance: input.safety.killSwitchActive
        ? "observe"
        : socialPressure
          ? "promote"
          : "observe",
      confidence: socialPressure ? 0.7 : 0.45,
      rationale: `Social wants ${publicSafeTopic(input.social?.requestedNarrative, "Base builder safety")} with ${positiveNumber(safeNumber(input.social?.pendingDrafts, 0))} drafts queued.`,
    },
    {
      agent: "trading",
      stance: input.safety.killSwitchActive ? "observe" : marketStance,
      confidence: marketStance === "promote" ? 0.78 : marketStance === "block" ? 0.82 : 0.6,
      rationale:
        marketStance === "promote"
          ? "Trading signals lean constructive, but remain context-only."
          : marketStance === "block"
            ? "Trading signal summary is dominated by blocked or low-safety signals."
            : marketStance === "caution"
              ? "Trading signal summary is mixed and needs review."
              : "Trading signal summary has no actionable momentum.",
    },
    {
      agent: "scam_detector",
      stance: input.safety.killSwitchActive ? "observe" : scamStance,
      confidence: Math.round(
        Math.max(0.4, Math.min(0.99, safeNumber(input.scamDetector?.confidence, scamStance === "block" ? 0.9 : 0.65))) * 100,
      ) / 100,
      rationale:
        scamStance === "block"
          ? `Scam detector vetoed with ${uniqueStrings(input.scamDetector?.criticalFlags ?? [], ["risk flags"]).join(" + ")}.`
          : scamStance === "caution"
            ? "Scam detector allows discussion only with safety caveats."
            : "Scam detector sees no blocking flags in the shared snapshot.",
    },
  ];
  const consensus = resolveCrossAgentConsensus(input.safety, participants, input.market);
  const constraints = [
    "Cross-agent negotiation is advisory context sharing only.",
    "Review gates remain required before any social platform write.",
    "No trade execution, wallet transfer, or buy/sell instruction may come from negotiation output.",
    "No autonomous live write is allowed from cross-agent negotiation decisions.",
  ];
  if (input.safety.killSwitchActive) {
    constraints.unshift(
      "Kill switch active — advisory observe-only mode; no autonomous action.",
    );
  }

  return {
    generatedAt: safeDate.toISOString(),
    status: input.safety.killSwitchActive ? "paused" : "active",
    consensus,
    participants,
    sharedContext: buildCrossAgentSharedContext(input),
    recommendedActions: input.safety.killSwitchActive
      ? []
      : buildCrossAgentActions(consensus),
    constraints,
  };
}

export function buildCrossAgentNegotiationPromptContext(
  plan: CrossAgentNegotiationPlan,
): string {
  return [
    `Cross-agent negotiation status: ${plan.status}`,
    `Cross-agent consensus: ${plan.consensus}`,
    "Participants:",
    ...plan.participants.map(
      (participant) =>
        `- ${participant.agent}: ${participant.stance} (${participant.confidence}) — ${participant.rationale}`,
    ),
    "Shared context:",
    ...plan.sharedContext.map((item) => `- ${item}`),
    "Recommended actions:",
    ...(plan.recommendedActions.length
      ? plan.recommendedActions.map(
          (action) =>
            `- ${action.owner}: ${action.action} [${action.priority}] — ${action.rationale}; gate ${action.safetyGate}`,
        )
      : ["- none while paused"]),
    "Constraints:",
    ...plan.constraints.map((constraint) => `- ${constraint}`),
  ].join("\n");
}

function buildRecommendations(
  planStatus: AutonomousPlanStatus,
  goals: AutonomousGoal[],
  contentFocus: AutonomousContentFocus,
  sleepWake?: SleepWakeSchedule,
): string[] {
  if (planStatus === "paused") {
    return [
      "Keep listener/read-only monitoring active if allowed, but do not draft live write actions.",
      "Clear the kill switch only after admin review confirms the incident is resolved.",
    ];
  }

  const recommendations = goals
    .filter((goal) => goal.priority === "high")
    .map(
      (goal) => `Prioritize ${goal.label.toLowerCase()} — ${goal.rationale}`,
    );

  if (sleepWake) {
    recommendations.push(sleepWake.recommendation);
  }

  if (contentFocus.avoidTopics.length || contentFocus.reduceTopics.length) {
    recommendations.push(
      `Rotate away from fatigued topics: ${[
        ...contentFocus.avoidTopics,
        ...contentFocus.reduceTopics,
      ].join(" + ")}.`,
    );
  }

  recommendations.push(
    `Lean content toward ${contentFocus.primaryStyles.join(" + ")} using ${contentFocus.primaryTopics.slice(0, 3).join(" + ")}.`,
  );

  return recommendations;
}

export function buildAutonomousGoalPlanFromRuntimeSnapshot(
  snapshot: AutonomousRuntimeSnapshotInput,
): AutonomousGoalPlan {
  const env = snapshot.env ?? process.env;
  const date = coerceDate(snapshot.now);
  const safeDate = new Date(
    Number.isNaN(date.getTime()) ? Date.now() : date.getTime(),
  );
  const nowMs = safeDate.getTime();
  const posts = asRecordArray(snapshot.posts);
  const engagementLog = asRecordArray(snapshot.engagementLog);
  const signalDrafts = countSignalDrafts(snapshot.signalDraftQueue);
  const learning = extractLearningFromRuntimeMemory(snapshot.performanceMemory);
  const recentPosts = posts.filter((post) =>
    isWithinWindow(
      post,
      ["postedAt", "createdAt", "timestamp"],
      nowMs,
      WEEK_MS,
    ),
  );
  const recentEngagement = engagementLog.filter((entry) =>
    isWithinWindow(
      entry,
      ["timestamp", "createdAt", "postedAt"],
      nowMs,
      DAY_MS,
    ),
  );
  const replyBacklog = recentEngagement.filter(
    (entry) =>
      entry.type === "escalated" ||
      entry.type === "queued" ||
      entry.type === "draft",
  ).length;
  const killSwitchActive = snapshot.killSwitch?.killed === true;
  const safety: AutonomousSafetyInput = {
    dryRun: env.SOCIAL_DRY_RUN !== "false",
    livePostingEnabled:
      env.SOCIAL_DRY_RUN === "false" &&
      env.SOCIAL_LIVE_POSTING_APPROVED === "APPROVE EXECUTION" &&
      !killSwitchActive,
    killSwitchActive,
    liveTradingEnabled:
      env.TRADING_DRY_RUN === "false" &&
      env.TRADING_LIVE_EXECUTION_APPROVED === "APPROVE EXECUTION" &&
      !killSwitchActive,
  };
  const marketNarrativeInput = extractMarketNarrativeInput(
    env,
    snapshot.tradingSignals,
  );

  return buildAutonomousGoalPlan({
    now: safeDate,
    timezone: snapshot.timezone,
    safety,
    metrics: {
      followers: numberFromEnv(
        env,
        ["SOCIAL_FOLLOWER_COUNT", "TWITTER_FOLLOWER_COUNT"],
        0,
      ),
      followerTarget: numberFromEnv(
        env,
        ["SOCIAL_FOLLOWER_TARGET", "TWITTER_FOLLOWER_TARGET"],
        1000,
      ),
      weeklyPostCount: recentPosts.length,
      weeklyPostTarget: numberFromEnv(env, ["SOCIAL_WEEKLY_POST_TARGET"], 21),
      averageEngagementScore: learning.averageEngagementScore,
      engagementTarget: numberFromEnv(env, ["SOCIAL_ENGAGEMENT_TARGET"], 25),
      mentions24h: recentEngagement.length,
      replyBacklog,
      pendingSignalDrafts: signalDrafts.pending,
      approvedSignalDrafts: signalDrafts.approved,
    },
    learning: learning.learning,
    selfHealingStrategy: {
      entries: asRecordArray(snapshot.performanceMemory?.entries).map((entry) => ({
        id: typeof entry.id === "string" ? entry.id : undefined,
        topic: typeof entry.topic === "string" ? entry.topic : undefined,
        style: typeof entry.style === "string" ? entry.style : undefined,
        createdAt: typeof entry.createdAt === "string" ? entry.createdAt : undefined,
        metrics:
          entry.metrics &&
          typeof entry.metrics === "object" &&
          !Array.isArray(entry.metrics)
            ? (entry.metrics as Partial<PerformanceMetrics>)
            : undefined,
      })),
    },
    marketNarrative: marketNarrativeInput,
    crossAgentNegotiation: {
      now: safeDate,
      safety,
      social: {
        requestedNarrative: marketNarrativeInput.topSignals?.[0]?.pair
          ? `${marketNarrativeInput.topSignals[0].pair} market watch`
          : "Base builder safety",
        pendingDrafts: signalDrafts.pending,
        engagementGap: positiveNumber(
          numberFromEnv(env, ["SOCIAL_ENGAGEMENT_TARGET"], 25) -
            learning.averageEngagementScore,
        ),
      },
      market: marketNarrativeInput,
      scamDetector: extractScamDetectorInput(snapshot.tradingSignals),
    },
    autonomyMemory: normalizeAutonomyMemoryInput(snapshot.autonomyMemory),
    schedule: {
      now: safeDate,
      timezone: snapshot.timezone,
    },
  });
}

export function buildAutonomousGoalPlan(
  input: AutonomousDecisionInput,
): AutonomousGoalPlan {
  const date = coerceDate(input.now);
  const safeDate = new Date(
    Number.isNaN(date.getTime()) ? Date.now() : date.getTime(),
  );
  const tier = resolveAutonomyTier(input.safety);
  const status: AutonomousPlanStatus = input.safety.killSwitchActive
    ? "paused"
    : "active";
  const liveAllowed = livePostingAllowed(input.safety);
  const contentFocus = buildContentFocus(input.learning);
  const sleepWake = buildSleepWakeSchedule({
    ...input.schedule,
    now: input.schedule?.now ?? safeDate,
    timezone: input.schedule?.timezone ?? input.timezone ?? DEFAULT_TIMEZONE,
  });

  const dailyGoals: AutonomousGoal[] = [];
  const weeklyGoals: AutonomousGoal[] = [buildWeeklyCadenceGoal(input.metrics)];

  if (!input.safety.killSwitchActive) {
    dailyGoals.push(
      buildDailyGrowthGoal(input.metrics, liveAllowed, sleepWake),
    );

    const selfHealingGoal = buildSelfHealingGoal(input.metrics);
    if (selfHealingGoal) dailyGoals.push(selfHealingGoal);

    const replyGoal = buildReplyGoal(input.metrics);
    if (replyGoal) dailyGoals.push(replyGoal);

    const signalGoal = buildSignalDraftGoal(input.metrics);
    if (signalGoal) dailyGoals.push(signalGoal);
  }

  const allGoals = [...dailyGoals, ...weeklyGoals];
  const followerGap = positiveNumber(
    input.metrics.followerTarget - input.metrics.followers,
  );
  const engagementGap = positiveNumber(
    input.metrics.engagementTarget - input.metrics.averageEngagementScore,
  );
  const marketNarrative = input.marketNarrative
    ? buildMarketNarrativePlan({
        now: safeDate,
        market: input.marketNarrative,
        safety: input.safety,
      })
    : undefined;
  const crossAgentNegotiation = input.crossAgentNegotiation
    ? buildCrossAgentNegotiationPlan({
        ...input.crossAgentNegotiation,
        now: input.crossAgentNegotiation.now ?? safeDate,
        safety: input.crossAgentNegotiation.safety ?? input.safety,
      })
    : undefined;
  const autonomyMemory = input.autonomyMemory
    ? buildAutonomyMemoryPlan({
        now: safeDate,
        safety: input.safety,
        memory: input.autonomyMemory,
      })
    : undefined;
  const selfHealingStrategy = buildSelfHealingStrategyPlan({
    now: safeDate,
    safety: input.safety,
    metrics: {
      averageEngagementScore: input.metrics.averageEngagementScore,
      engagementTarget: input.metrics.engagementTarget,
    },
    performanceMemory: input.selfHealingStrategy,
  });
  const recommendedNextActions = buildRecommendations(
    status,
    allGoals,
    contentFocus,
    sleepWake,
  );
  if (marketNarrative && marketNarrative.status === "active") {
    recommendedNextActions.push(
      `Market narrative: ${marketNarrative.primaryNarrative.topic} — ${marketNarrative.primaryNarrative.angle}`,
    );
  }
  if (crossAgentNegotiation && crossAgentNegotiation.status === "active") {
    recommendedNextActions.push(
      `Cross-agent negotiation: ${crossAgentNegotiation.consensus} consensus with ${crossAgentNegotiation.sharedContext.length} shared context items; keep actions advisory/review-only.`,
    );
  }
  if (autonomyMemory && autonomyMemory.status === "active") {
    recommendedNextActions.push(
      `Memory recommendations: ${autonomyMemory.recommendations.join(" ")}`,
    );
  }
  if (selfHealingStrategy.status === "active") {
    recommendedNextActions.push(
      `Self-healing strategy: rotate away from ${[
        ...selfHealingStrategy.reducedTopics,
        ...selfHealingStrategy.reducedStyles,
      ].join(" + ") || "low-signal content"} and test ${[
        ...selfHealingStrategy.promotedTopics,
        ...selfHealingStrategy.promotedStyles,
      ].join(" + ") || "fresh Base builder angles"}.`,
    );
  }

  return {
    generatedAt: safeDate.toISOString(),
    timezone: input.timezone ?? DEFAULT_TIMEZONE,
    status,
    autonomyTier: tier,
    summary:
      status === "paused"
        ? "Autonomous decision engine paused by kill switch; observing only."
        : `Active advisory goals with follower gap ${followerGap}, engagement gap ${engagementGap}, and ${input.metrics.pendingSignalDrafts} pending signal drafts.`,
    safety: {
      dryRun: input.safety.dryRun,
      livePostingAllowed: liveAllowed,
      liveTradingAllowed: Boolean(
        input.safety.liveTradingEnabled && !input.safety.killSwitchActive,
      ),
      killSwitchActive: input.safety.killSwitchActive,
    },
    sleepWake,
    selfHealingStrategy,
    ...(marketNarrative ? { marketNarrative } : {}),
    ...(crossAgentNegotiation ? { crossAgentNegotiation } : {}),
    ...(autonomyMemory ? { autonomyMemory } : {}),
    constraints: buildConstraints(input.safety, sleepWake),
    contentFocus,
    dailyGoals,
    weeklyGoals,
    recommendedNextActions,
  };
}

export function buildAutonomyMemoryPromptContext(
  memory: AutonomyMemoryPlan,
): string {
  return [
    `Autonomy memory status: ${memory.status}`,
    `Generated at: ${memory.generatedAt}`,
    `strategy wins: ${memory.recall.strategyWins.join(", ") || "none"}`,
    `strategy risks: ${memory.recall.strategyRisks.join(", ") || "none"}`,
    `interaction opportunities: ${memory.recall.interactionOpportunities.join(", ") || "none"}`,
    `risk events: ${memory.recall.riskEvents.join(", ") || "none"}`,
    `recent events: ${memory.recall.recentEvents.join(", ") || "none"}`,
    "recommendations:",
    ...memory.recommendations.map((recommendation) => `- ${recommendation}`),
    "constraints:",
    ...memory.constraints.map((constraint) => `- ${constraint}`),
  ].join("\n");
}

export function buildAutonomyDecisionReceipt(
  plan: AutonomousGoalPlan,
  options: AutonomyDecisionReceiptOptions = {},
): AutonomyDecisionReceipt {
  const safetyGates = Array.from(
    new Set([
      "Review required before any platform write.",
      "Live social approval remains separate from trading approval.",
      "Dry-run and kill switch posture must be checked before execution.",
      "Receipt is advisory only and records no side effects.",
      ...plan.constraints,
      ...plan.dailyGoals.map((goal) => goal.safetyGate),
      ...plan.weeklyGoals.map((goal) => goal.safetyGate),
    ].map((item) => sanitizeReceiptGate(item))),
  ).slice(0, 12);

  return {
    kind: "autonomy_decision_receipt",
    generatedAt: plan.generatedAt,
    source: sanitizeMemoryText(options.source, "autonomy-decision-engine"),
    summary: {
      status: plan.status,
      autonomyTier: plan.autonomyTier,
      sleepWakeState: plan.sleepWake.state,
      dailyGoalCount: plan.dailyGoals.length,
      weeklyGoalCount: plan.weeklyGoals.length,
      recommendedActionCount: plan.recommendedNextActions.length,
    },
    review: {
      status: "pending_review",
      ...(options.operator ? { operator: sanitizeMemoryText(options.operator, "operator") } : {}),
      ...(options.note ? { note: sanitizeMemoryText(options.note, "review note") } : {}),
    },
    sideEffects: {
      livePostExecuted: false,
      tradeExecuted: false,
      providerCallExecuted: false,
    },
    safetyGates,
    recommendedActions: plan.recommendedNextActions
      .map((action) => sanitizeMemoryText(action, "review action"))
      .slice(0, 8),
    constraints: plan.constraints
      .map((constraint) => sanitizeMemoryText(constraint, "review constraint"))
      .slice(0, 8),
  };
}

export function buildAutonomyDecisionReceiptPromptContext(
  receipt: AutonomyDecisionReceipt,
): string {
  const actions = receipt.recommendedActions.length
    ? receipt.recommendedActions.map((action) => sanitizeMemoryText(action, "review action")).join("; ")
    : "No immediate action; keep observing.";
  const gates = receipt.safetyGates.length
    ? receipt.safetyGates.map((gate) => sanitizeReceiptGate(gate)).join("; ")
    : "Review required before execution.";

  return [
    "Autonomy decision receipt:",
    `- status: ${sanitizeMemoryText(receipt.review.status, "pending_review")}`,
    `- source: ${sanitizeMemoryText(receipt.source, "receipt source")}`,
    `- autonomy tier: ${sanitizeMemoryText(receipt.summary.autonomyTier, "autonomy tier")}`,
    `- plan status: ${sanitizeMemoryText(receipt.summary.status, "plan status")}`,
    `- sleep/wake: ${sanitizeMemoryText(receipt.summary.sleepWakeState, "sleep wake state")}`,
    `- side effects: live_post=${receipt.sideEffects.livePostExecuted}, trade=${receipt.sideEffects.tradeExecuted}, provider=${receipt.sideEffects.providerCallExecuted}`,
    `- recommended actions: ${actions}`,
    `- safety gates: ${gates}`,
  ].join("\n");
}

export function buildAutonomousGoalPromptContext(
  plan: AutonomousGoalPlan,
): string {
  const dailyGoals = plan.dailyGoals.length
    ? plan.dailyGoals
        .map(
          (goal) =>
            `- [${goal.priority}] ${goal.label}: target ${goal.targetCount}, action ${goal.action}, gate ${goal.safetyGate}`,
        )
        .join("\n")
    : "- none while paused";

  const weeklyGoals = plan.weeklyGoals
    .map(
      (goal) =>
        `- [${goal.priority}] ${goal.label}: ${goal.currentCount}/${goal.targetCount}, action ${goal.action}`,
    )
    .join("\n");
  const marketNarrative = plan.marketNarrative
    ? [
        `- posture: ${plan.marketNarrative.posture}`,
        `- topic: ${plan.marketNarrative.primaryNarrative.topic}`,
        `- angle: ${plan.marketNarrative.primaryNarrative.angle}`,
        `- drafts: ${plan.marketNarrative.recommendedDrafts.length}`,
      ].join("\n")
    : "- none";
  const selfHealingStrategy = plan.selfHealingStrategy
    ? [
        `- status: ${plan.selfHealingStrategy.status}`,
        `- severity: ${plan.selfHealingStrategy.severity}`,
        `- promote: ${[
          ...plan.selfHealingStrategy.promotedTopics,
          ...plan.selfHealingStrategy.promotedStyles,
        ].join(", ") || "none"}`,
        `- reduce: ${[
          ...plan.selfHealingStrategy.reducedTopics,
          ...plan.selfHealingStrategy.reducedStyles,
        ].join(", ") || "none"}`,
      ].join("\n")
    : "- none";
  const crossAgentNegotiation = plan.crossAgentNegotiation
    ? [
        `- consensus: ${plan.crossAgentNegotiation.consensus}`,
        `- status: ${plan.crossAgentNegotiation.status}`,
        `- participants: ${plan.crossAgentNegotiation.participants.map((participant) => `${participant.agent}:${participant.stance}`).join(", ")}`,
        `- shared context: ${plan.crossAgentNegotiation.sharedContext.length}`,
        `- recommended actions: ${plan.crossAgentNegotiation.recommendedActions.length}`,
      ].join("\n")
    : "- none";
  const autonomyMemory = plan.autonomyMemory
    ? [
        `- status: ${plan.autonomyMemory.status}`,
        `- strategy wins: ${plan.autonomyMemory.recall.strategyWins.join(", ") || "none"}`,
        `- memory recommendations: ${plan.autonomyMemory.recommendations.length}`,
        `- risk events: ${plan.autonomyMemory.recall.riskEvents.length}`,
      ].join("\n")
    : "- none";

  return [
    `Autonomous decision status: ${plan.status}`,
    `Autonomy tier: ${plan.autonomyTier}`,
    `Generated at: ${plan.generatedAt}`,
    `Timezone: ${plan.timezone}`,
    `Live posting allowed: ${plan.safety.livePostingAllowed}`,
    `Live trading allowed: ${plan.safety.liveTradingAllowed}`,
    `Sleep/wake state: ${plan.sleepWake.state}`,
    `Posting intensity: ${plan.sleepWake.postingIntensity}`,
    `Draft multiplier: ${plan.sleepWake.recommendedDraftMultiplier}`,
    `Schedule recommendation: ${plan.sleepWake.recommendation}`,
    `Summary: ${plan.summary}`,
    `Primary styles: ${plan.contentFocus.primaryStyles.join(", ")}`,
    `Primary topics: ${plan.contentFocus.primaryTopics.join(", ")}`,
    `Avoid topics: ${plan.contentFocus.avoidTopics.join(", ") || "none"}`,
    `Reduce topics: ${plan.contentFocus.reduceTopics.join(", ") || "none"}`,
    "Daily goals:",
    dailyGoals,
    "Weekly goals:",
    weeklyGoals,
    "Self-healing strategy:",
    selfHealingStrategy,
    "Market narrative:",
    marketNarrative,
    "Cross-agent negotiation:",
    crossAgentNegotiation,
    "Autonomy memory:",
    autonomyMemory,
    "Constraints:",
    ...plan.constraints.map((constraint) => `- ${constraint}`),
    "Recommended next actions:",
    ...plan.recommendedNextActions.map((action) => `- ${action}`),
  ].join("\n");
}
