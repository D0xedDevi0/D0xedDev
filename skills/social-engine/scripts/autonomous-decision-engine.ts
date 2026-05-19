/**
 * Social Engine — Autonomous Decision Engine
 *
 * Pure goal-setting helpers for Phase 30 autonomy. This module converts current
 * growth targets, social-learning hints, and safety posture into advisory daily
 * and weekly goals. It does not post, trade, call providers, or read secrets.
 */

import type { ContentStyle } from "./content-generator.js";
import { buildLearningInsights, scorePerformanceMetrics } from "./social-learning.js";

export type AutonomousPlanStatus = "active" | "paused";
export type AutonomyTier = "observer" | "review_first" | "controlled_live";
export type SleepWakeState = "awake" | "maintenance" | "sleep";
export type PostingIntensity = "boost" | "normal" | "reduce";
export type AutonomousGoalAction =
  | "draft_review"
  | "reply_review"
  | "strategy_adjustment"
  | "publish_live";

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
}

export interface AutonomousRuntimeSnapshotInput {
  now?: Date | string | number;
  timezone?: string;
  env?: Record<string, string | undefined>;
  posts?: Array<Record<string, unknown>>;
  engagementLog?: Array<Record<string, unknown>>;
  performanceMemory?: Record<string, unknown>;
  signalDraftQueue?: Record<string, unknown>;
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
  { id: "prime-morning", label: "morning builder window", startHour: 9, endHour: 12, weight: 1.35 },
  { id: "prime-afternoon", label: "afternoon builder window", startHour: 13, endHour: 17, weight: 1.15 },
  { id: "maintenance-evening", label: "evening maintenance window", startHour: 18, endHour: 22, weight: 0.8 },
  { id: "overnight-sleep", label: "overnight low-engagement window", startHour: 0, endHour: 6, weight: 0.25 },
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
  return Boolean(timestamp && timestamp >= nowMs - windowMs && timestamp <= nowMs);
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
  return Math.round((usable.reduce((sum, value) => sum + value, 0) / usable.length) * 100) / 100;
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
    id: typeof entry.id === "string" ? entry.id : `${entry.createdAt ?? "runtime"}`,
    topic: typeof entry.topic === "string" ? entry.topic : DEFAULT_TOPICS[0],
    style: normalizeStyle(entry.style),
    createdAt:
      typeof entry.createdAt === "string"
        ? entry.createdAt
        : new Date(0).toISOString(),
    metrics:
      entry.metrics && typeof entry.metrics === "object" && !Array.isArray(entry.metrics)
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
  if (typeof input === "string" || typeof input === "number") return new Date(input);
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

function resolveTimezone(timezone: string): { timezone: string; warning?: string } {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(new Date(0));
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
  if (!window.id || startHour < 0 || startHour > 23 || endHour < 0 || endHour > 23) {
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

export function buildSleepWakeSchedule(input: SleepWakeInput = {}): SleepWakeSchedule {
  const timezoneResult = resolveTimezone(input.timezone ?? DEFAULT_TIMEZONE);
  const timezone = timezoneResult.timezone;
  const date = coerceDate(input.now);
  const safeDate = new Date(Number.isNaN(date.getTime()) ? Date.now() : date.getTime());
  const localHour = getLocalHour(safeDate, timezone);
  const windows = (input.windows?.length ? input.windows : DEFAULT_SLEEP_WAKE_WINDOWS)
    .map(normalizeWindow)
    .filter(Boolean) as SleepWakeWindow[];
  const currentWindow = windows.find((window) => windowContainsHour(window, localHour)) ?? null;
  const recommendedDraftMultiplier = clampMultiplier(currentWindow?.weight ?? 1);
  const postingIntensity = intensityFromMultiplier(recommendedDraftMultiplier);
  const state = stateFromMultiplier(recommendedDraftMultiplier);
  const windowName = currentWindow?.label ?? currentWindow?.id ?? "default neutral window";
  const recommendation = postingIntensity === "boost"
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

function clampInteger(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.ceil(value)));
}

function positiveNumber(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function uniqueStrings(values: Array<string | null | undefined>, fallback: string[]): string[] {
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

function uniqueStyles(values: Array<ContentStyle | null | undefined>): ContentStyle[] {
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
    constraints.unshift("Kill switch is active — pause posting/reply goals and observe only.");
  }

  if (safety.dryRun || !safety.livePostingEnabled) {
    constraints.push("Live posting is disabled — route output to draft/review queues only.");
  }

  if (!safety.liveTradingEnabled) {
    constraints.push("Live trading is disabled — trading signals may inform drafts only.");
  }

  if (sleepWake) {
    constraints.push(...sleepWake.constraints.map((constraint) => `Sleep/wake: ${constraint}`));
  }

  return constraints;
}

function buildContentFocus(learning?: AutonomousLearningInput): AutonomousContentFocus {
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
  const followerGap = positiveNumber(metrics.followerTarget - metrics.followers);
  const weeklyPostGap = positiveNumber(metrics.weeklyPostTarget - metrics.weeklyPostCount);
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
  const action: AutonomousGoalAction = liveAllowed && !isSleepReduction
    ? "publish_live"
    : "draft_review";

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

function buildWeeklyCadenceGoal(metrics: AutonomousMetricsInput): AutonomousGoal {
  return {
    id: "weekly-cadence",
    horizon: "weekly",
    label: "Hit weekly content cadence target",
    targetCount: clampInteger(metrics.weeklyPostTarget, 1, 100),
    currentCount: clampInteger(metrics.weeklyPostCount, 0, 100),
    priority: metrics.weeklyPostCount < metrics.weeklyPostTarget ? "high" : "low",
    action: "strategy_adjustment",
    rationale: `Weekly cadence is ${metrics.weeklyPostCount}/${metrics.weeklyPostTarget}.`,
    safetyGate: "strategy-only goal; no direct platform write",
  };
}

function buildSelfHealingGoal(metrics: AutonomousMetricsInput): AutonomousGoal | null {
  const engagementGap = positiveNumber(
    metrics.engagementTarget - metrics.averageEngagementScore,
  );
  const engagementRatio = metrics.engagementTarget > 0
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

function buildReplyGoal(metrics: AutonomousMetricsInput): AutonomousGoal | null {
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
    safetyGate: "safe-only replies must stay in human/admin review unless separately approved",
  };
}

function buildSignalDraftGoal(metrics: AutonomousMetricsInput): AutonomousGoal | null {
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
    safetyGate: "signal approval is not publication and never triggers trade execution",
  };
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
    .map((goal) => `Prioritize ${goal.label.toLowerCase()} — ${goal.rationale}`);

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
  const safeDate = new Date(Number.isNaN(date.getTime()) ? Date.now() : date.getTime());
  const nowMs = safeDate.getTime();
  const posts = asRecordArray(snapshot.posts);
  const engagementLog = asRecordArray(snapshot.engagementLog);
  const signalDrafts = countSignalDrafts(snapshot.signalDraftQueue);
  const learning = extractLearningFromRuntimeMemory(snapshot.performanceMemory);
  const recentPosts = posts.filter((post) =>
    isWithinWindow(post, ["postedAt", "createdAt", "timestamp"], nowMs, WEEK_MS),
  );
  const recentEngagement = engagementLog.filter((entry) =>
    isWithinWindow(entry, ["timestamp", "createdAt", "postedAt"], nowMs, DAY_MS),
  );
  const replyBacklog = recentEngagement.filter(
    (entry) => entry.type === "escalated" || entry.type === "queued" || entry.type === "draft",
  ).length;
  const killSwitchActive = snapshot.killSwitch?.killed === true;

  return buildAutonomousGoalPlan({
    now: safeDate,
    timezone: snapshot.timezone,
    safety: {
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
    },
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
  const safeDate = new Date(Number.isNaN(date.getTime()) ? Date.now() : date.getTime());
  const tier = resolveAutonomyTier(input.safety);
  const status: AutonomousPlanStatus = input.safety.killSwitchActive ? "paused" : "active";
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
    dailyGoals.push(buildDailyGrowthGoal(input.metrics, liveAllowed, sleepWake));

    const selfHealingGoal = buildSelfHealingGoal(input.metrics);
    if (selfHealingGoal) dailyGoals.push(selfHealingGoal);

    const replyGoal = buildReplyGoal(input.metrics);
    if (replyGoal) dailyGoals.push(replyGoal);

    const signalGoal = buildSignalDraftGoal(input.metrics);
    if (signalGoal) dailyGoals.push(signalGoal);
  }

  const allGoals = [...dailyGoals, ...weeklyGoals];
  const followerGap = positiveNumber(input.metrics.followerTarget - input.metrics.followers);
  const engagementGap = positiveNumber(
    input.metrics.engagementTarget - input.metrics.averageEngagementScore,
  );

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
    constraints: buildConstraints(input.safety, sleepWake),
    contentFocus,
    dailyGoals,
    weeklyGoals,
    recommendedNextActions: buildRecommendations(status, allGoals, contentFocus, sleepWake),
  };
}

export function buildAutonomousGoalPromptContext(plan: AutonomousGoalPlan): string {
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
    "Constraints:",
    ...plan.constraints.map((constraint) => `- ${constraint}`),
    "Recommended next actions:",
    ...plan.recommendedNextActions.map((action) => `- ${action}`),
  ].join("\n");
}
