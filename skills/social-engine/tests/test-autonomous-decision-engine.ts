/**
 * Social Engine — Autonomous Decision Engine Tests
 *
 * Step 6 / Phase 30: autonomous daily + weekly content goal-setting.
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-autonomous-decision-engine.ts
 */

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import {
  buildAutonomousGoalPlan,
  buildAutonomousGoalPromptContext,
  buildAutonomousGoalPlanFromRuntimeSnapshot,
  buildAutonomyMemoryPlan,
  buildAutonomyMemoryPromptContext,
  buildAutonomyDecisionReceipt,
  buildAutonomyDecisionReceiptPromptContext,
  buildCrossAgentNegotiationPlan,
  buildCrossAgentNegotiationPromptContext,
  buildMarketNarrativePlan,
  buildMarketNarrativePromptContext,
  buildSelfHealingStrategyPlan,
  buildSleepWakeSchedule,
  type AutonomousDecisionInput,
} from "../scripts/autonomous-decision-engine.js";

const REPO_ROOT = process.cwd();

let passed = 0;
let failed = 0;

async function test(
  name: string,
  fn: () => void | Promise<void>,
): Promise<void> {
  try {
    await fn();
    console.log(`  ✅  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌  ${name}`);
    console.error(`       ${(err as Error).message}`);
    failed++;
  }
}

function baseInput(
  overrides: Partial<AutonomousDecisionInput> = {},
): AutonomousDecisionInput {
  return {
    now: "2026-05-18T13:00:00.000Z",
    timezone: "America/New_York",
    safety: {
      dryRun: true,
      livePostingEnabled: false,
      killSwitchActive: false,
      liveTradingEnabled: false,
    },
    metrics: {
      followers: 1200,
      followerTarget: 1500,
      weeklyPostCount: 10,
      weeklyPostTarget: 21,
      averageEngagementScore: 14,
      engagementTarget: 25,
      mentions24h: 8,
      replyBacklog: 3,
      pendingSignalDrafts: 4,
      approvedSignalDrafts: 1,
    },
    learning: {
      leanStyles: ["community", "alpha"],
      leanTopics: ["x402 agents", "Base security"],
      avoidTopics: ["generic gm"],
      reduceTopics: ["Base blue grind"],
    },
    ...overrides,
  };
}

async function main(): Promise<void> {
  console.log("\n🧪  Autonomous decision engine tests\n");

  await test("builds daily and weekly growth goals from follower/post gaps", () => {
    const plan = buildAutonomousGoalPlan(baseInput());

    assert.equal(plan.status, "active");
    assert.equal(plan.autonomyTier, "review_first");
    assert.equal(plan.safety.livePostingAllowed, false);
    assert.match(plan.summary, /follower gap/i);
    assert.ok(
      plan.dailyGoals.some(
        (goal) => goal.id === "daily-growth-posts" && goal.targetCount >= 2,
      ),
      "expected a daily growth posting goal",
    );
    assert.ok(
      plan.weeklyGoals.some(
        (goal) => goal.id === "weekly-cadence" && goal.targetCount === 21,
      ),
      "expected weekly cadence target to mirror configured weeklyPostTarget",
    );
    assert.deepEqual(plan.contentFocus.primaryStyles, ["community", "alpha"]);
  });

  await test("kill switch pauses active goals and keeps decisions advisory only", () => {
    const plan = buildAutonomousGoalPlan(
      baseInput({
        safety: {
          dryRun: true,
          livePostingEnabled: false,
          killSwitchActive: true,
          liveTradingEnabled: false,
        },
      }),
    );

    assert.equal(plan.status, "paused");
    assert.equal(plan.autonomyTier, "observer");
    assert.equal(plan.safety.livePostingAllowed, false);
    assert.ok(
      plan.constraints.some((constraint) => /kill switch/i.test(constraint)),
    );
    assert.ok(
      plan.dailyGoals.every((goal) => goal.action !== "publish_live"),
      "paused plans must not contain live publish goals",
    );
  });

  await test("engagement decline creates a self-healing goal with topic rotation", () => {
    const plan = buildAutonomousGoalPlan(
      baseInput({
        metrics: {
          followers: 1400,
          followerTarget: 1500,
          weeklyPostCount: 19,
          weeklyPostTarget: 21,
          averageEngagementScore: 5,
          engagementTarget: 25,
          mentions24h: 1,
          replyBacklog: 0,
          pendingSignalDrafts: 0,
          approvedSignalDrafts: 0,
        },
      }),
    );

    assert.ok(
      plan.dailyGoals.some((goal) => goal.id === "daily-self-heal-engagement"),
      "expected self-healing engagement recovery goal",
    );
    assert.deepEqual(plan.contentFocus.avoidTopics, ["generic gm"]);
    assert.ok(
      plan.recommendedNextActions.some((action) => /rotate away/i.test(action)),
      "expected explicit topic-rotation recommendation",
    );
  });

  await test("prompt context is public-safe and includes no live write approval", () => {
    const plan = buildAutonomousGoalPlan(baseInput());
    const context = buildAutonomousGoalPromptContext(plan);

    assert.match(context, /Autonomous decision status: active/i);
    assert.match(context, /review_first/i);
    assert.match(context, /live posting allowed: false/i);
    assert.match(context, /x402 agents/i);
    assert.doesNotMatch(context, /APPROVE EXECUTION/);
    assert.doesNotMatch(context, /private key|token|secret/i);
  });

  await test("runtime snapshot wiring derives metrics without reading secrets or posting", () => {
    const plan = buildAutonomousGoalPlanFromRuntimeSnapshot({
      now: "2026-05-18T13:00:00.000Z",
      env: {
        SOCIAL_DRY_RUN: "false",
        SOCIAL_LIVE_POSTING_APPROVED: "APPROVE EXECUTION",
        TWITTER_API_KEY: "do-not-leak",
        SOCIAL_WEEKLY_POST_TARGET: "14",
        SOCIAL_FOLLOWER_TARGET: "2000",
        SOCIAL_FOLLOWER_COUNT: "1500",
      },
      posts: [
        { id: "p1", postedAt: "2026-05-17T13:00:00.000Z", dryRun: false },
        { id: "p2", postedAt: "2026-05-10T13:00:00.000Z", dryRun: false },
      ],
      engagementLog: [
        { type: "reply", timestamp: "2026-05-18T12:00:00.000Z" },
        { type: "skipped", timestamp: "2026-05-18T11:00:00.000Z" },
        { type: "escalated", timestamp: "2026-05-18T10:00:00.000Z" },
        { type: "reply", timestamp: "2026-05-01T11:00:00.000Z" },
      ],
      performanceMemory: {
        entries: [
          {
            id: "m1",
            topic: "Base security",
            style: "alpha",
            createdAt: "2026-05-18T10:00:00.000Z",
            metrics: { impressions: 100, likes: 5, shares: 1, replies: 2 },
          },
        ],
      },
      signalDraftQueue: {
        items: [
          { status: "pending" },
          { status: "approved" },
          { status: "unsafe" },
        ],
      },
      killSwitch: { killed: false },
    });

    assert.equal(plan.autonomyTier, "controlled_live");
    assert.equal(plan.safety.livePostingAllowed, true);
    assert.equal(plan.weeklyGoals[0]?.currentCount, 1);
    assert.ok(
      plan.dailyGoals.some(
        (goal) =>
          goal.id === "daily-signal-draft-review" &&
          goal.targetCount === 2 &&
          goal.currentCount === 1,
      ),
      "expected pending + approved signal drafts to feed review goal",
    );
    assert.ok(
      plan.dailyGoals.some(
        (goal) => goal.id === "daily-reply-review" && goal.targetCount === 1,
      ),
      "expected escalated mentions to feed reply backlog while skipped mentions are ignored",
    );
    assert.doesNotMatch(JSON.stringify(plan), /do-not-leak|APPROVE EXECUTION/);
  });

  await test("sleep/wake model boosts high-signal windows without platform side effects", () => {
    const schedule = buildSleepWakeSchedule({
      now: "2026-05-18T14:00:00.000Z",
      timezone: "America/New_York",
      windows: [
        { id: "morning-builders", startHour: 9, endHour: 12, weight: 1.4 },
        { id: "dead-zone", startHour: 2, endHour: 5, weight: 0.25 },
      ],
    });

    assert.equal(schedule.state, "awake");
    assert.equal(schedule.currentWindow?.id, "morning-builders");
    assert.equal(schedule.postingIntensity, "boost");
    assert.equal(schedule.recommendedDraftMultiplier, 1.4);
    assert.ok(
      schedule.constraints.every((constraint) =>
        /advisory|no direct platform write/i.test(constraint),
      ),
    );
  });

  await test("sleep/wake model reduces posting during low-engagement hours", () => {
    const schedule = buildSleepWakeSchedule({
      now: "2026-05-18T06:30:00.000Z",
      timezone: "America/New_York",
      windows: [
        { id: "morning-builders", startHour: 9, endHour: 12, weight: 1.4 },
        { id: "dead-zone", startHour: 2, endHour: 5, weight: 0.25 },
      ],
    });

    assert.equal(schedule.state, "sleep");
    assert.equal(schedule.currentWindow?.id, "dead-zone");
    assert.equal(schedule.postingIntensity, "reduce");
    assert.equal(schedule.recommendedDraftMultiplier, 0.25);
    assert.match(schedule.recommendation, /reduce posting/i);
  });

  await test("sleep/wake context feeds autonomous plan constraints and recommendations", () => {
    const plan = buildAutonomousGoalPlan(
      baseInput({
        now: "2026-05-18T06:30:00.000Z",
        schedule: {
          windows: [
            { id: "dead-zone", startHour: 2, endHour: 5, weight: 0.25 },
          ],
        },
      }),
    );

    assert.equal(plan.sleepWake.state, "sleep");
    assert.ok(
      plan.constraints.some((constraint) => /sleep\/wake/i.test(constraint)),
      "expected sleep/wake advisory constraint",
    );
    assert.ok(
      plan.recommendedNextActions.some((action) =>
        /reduce posting/i.test(action),
      ),
      "expected sleep/wake recommendation",
    );
    assert.ok(
      plan.dailyGoals.every((goal) => goal.action !== "publish_live"),
      "sleep/wake recommendations must not force live platform writes",
    );
  });

  await test("sleep windows downgrade live publish goals and reduce target counts", () => {
    const plan = buildAutonomousGoalPlan(
      baseInput({
        now: "2026-05-18T06:30:00.000Z",
        safety: {
          dryRun: false,
          livePostingEnabled: true,
          killSwitchActive: false,
          liveTradingEnabled: false,
        },
        metrics: {
          followers: 900,
          followerTarget: 1500,
          weeklyPostCount: 0,
          weeklyPostTarget: 21,
          averageEngagementScore: 25,
          engagementTarget: 25,
          mentions24h: 0,
          replyBacklog: 0,
          pendingSignalDrafts: 0,
          approvedSignalDrafts: 0,
        },
        schedule: {
          windows: [
            { id: "dead-zone", startHour: 2, endHour: 5, weight: 0.25 },
          ],
        },
      }),
    );

    const growthGoal = plan.dailyGoals.find(
      (goal) => goal.id === "daily-growth-posts",
    );
    assert.equal(plan.sleepWake.state, "sleep");
    assert.equal(plan.safety.livePostingAllowed, true);
    assert.equal(growthGoal?.action, "draft_review");
    assert.equal(growthGoal?.targetCount, 1);
    assert.match(growthGoal?.safetyGate ?? "", /sleep\/wake/i);
  });

  await test("invalid timezone falls back safely instead of crashing", () => {
    const schedule = buildSleepWakeSchedule({
      now: "2026-05-18T14:00:00.000Z",
      timezone: "Not/A_Timezone",
    });

    assert.equal(schedule.timezone, "America/New_York");
    assert.ok(
      schedule.constraints.some((constraint) =>
        /invalid timezone/i.test(constraint),
      ),
      "expected invalid timezone to become an advisory constraint",
    );
  });

  await test("default sleep/wake windows cover every local hour", () => {
    for (let hour = 0; hour < 24; hour++) {
      const schedule = buildSleepWakeSchedule({
        now: `2026-05-18T${String(hour).padStart(2, "0")}:00:00.000Z`,
        timezone: "UTC",
      });

      assert.ok(
        schedule.currentWindow,
        `expected a default window for hour ${hour}`,
      );
      assert.doesNotMatch(schedule.recommendation, /default neutral window/i);
    }
  });

  await test("self-healing strategy planner detects decline and rotates weak topics/styles", () => {
    const strategy = buildSelfHealingStrategyPlan({
      now: "2026-05-19T14:00:00.000Z",
      safety: {
        dryRun: true,
        livePostingEnabled: false,
        killSwitchActive: false,
        liveTradingEnabled: false,
      },
      metrics: {
        averageEngagementScore: 8,
        engagementTarget: 24,
      },
      performanceMemory: {
        entries: [
          {
            id: "recent-1",
            topic: "generic gm",
            style: "shitpost",
            createdAt: "2026-05-19T12:00:00.000Z",
            metrics: { impressions: 20, likes: 0, shares: 0, replies: 0 },
          },
          {
            id: "recent-2",
            topic: "generic gm",
            style: "shitpost",
            createdAt: "2026-05-19T11:00:00.000Z",
            metrics: { impressions: 25, likes: 0, shares: 0, replies: 0 },
          },
          {
            id: "recent-3",
            topic: "generic gm",
            style: "shitpost",
            createdAt: "2026-05-19T10:00:00.000Z",
            metrics: { impressions: 15, likes: 0, shares: 0, replies: 0 },
          },
          {
            id: "winner-1",
            topic: "Base security",
            style: "scam-alert",
            createdAt: "2026-05-18T14:00:00.000Z",
            metrics: { impressions: 500, likes: 35, shares: 8, replies: 12 },
          },
          {
            id: "winner-2",
            topic: "x402 agents",
            style: "alpha",
            createdAt: "2026-05-18T13:00:00.000Z",
            metrics: { impressions: 420, likes: 30, shares: 6, replies: 9 },
          },
        ],
      },
    });

    assert.equal(strategy.status, "active");
    assert.equal(strategy.severity, "critical");
    assert.ok(
      strategy.triggers.some((trigger) => trigger.id === "engagement-decline"),
      "expected engagement decline trigger",
    );
    assert.ok(
      strategy.reducedTopics.includes("generic gm"),
      "expected fatigued weak topic to be reduced",
    );
    assert.ok(
      strategy.reducedStyles.includes("shitpost"),
      "expected weak style to be reduced",
    );
    assert.ok(
      strategy.promotedTopics.includes("Base security"),
      "expected winning topic promotion",
    );
    assert.ok(
      strategy.promotedStyles.includes("scam-alert"),
      "expected winning style promotion",
    );
    assert.ok(
      strategy.actions.some((action) => /rotate/i.test(action.rationale)),
      "expected topic/style rotation action",
    );
    assert.ok(
      strategy.constraints.every((constraint) =>
        /advisory|review|no autonomous live write/i.test(constraint),
      ),
    );
  });

  await test("self-healing strategy planner avoids overreacting to stable performance", () => {
    const strategy = buildSelfHealingStrategyPlan({
      now: "2026-05-19T14:00:00.000Z",
      safety: {
        dryRun: false,
        livePostingEnabled: true,
        killSwitchActive: false,
        liveTradingEnabled: false,
      },
      metrics: {
        averageEngagementScore: 26,
        engagementTarget: 24,
      },
      performanceMemory: {
        entries: [
          {
            id: "stable-1",
            topic: "Base builders",
            style: "community",
            createdAt: "2026-05-19T12:00:00.000Z",
            metrics: { impressions: 300, likes: 12, shares: 3, replies: 5 },
          },
          {
            id: "stable-2",
            topic: "x402 agents",
            style: "alpha",
            createdAt: "2026-05-19T11:00:00.000Z",
            metrics: { impressions: 280, likes: 10, shares: 3, replies: 4 },
          },
        ],
      },
    });

    assert.equal(strategy.status, "stable");
    assert.equal(strategy.severity, "none");
    assert.deepEqual(strategy.reducedTopics, []);
    assert.deepEqual(strategy.reducedStyles, []);
    assert.ok(
      strategy.actions.every((action) => action.action !== "strategy_adjustment"),
      "stable performance should not force a strategy adjustment",
    );
  });

  await test("self-healing strategy kill switch pauses actions and stays public-safe", () => {
    const strategy = buildSelfHealingStrategyPlan({
      now: "2026-05-19T14:00:00.000Z",
      safety: {
        dryRun: false,
        livePostingEnabled: true,
        killSwitchActive: true,
        liveTradingEnabled: true,
      },
      metrics: {
        averageEngagementScore: 2,
        engagementTarget: 30,
      },
      performanceMemory: {
        entries: [
          {
            id: "secret-check",
            topic: "private key alpha",
            style: "alpha",
            createdAt: "2026-05-19T12:00:00.000Z",
            metrics: { impressions: 1, likes: 0, shares: 0, replies: 0 },
          },
        ],
      },
    });

    assert.equal(strategy.status, "paused");
    assert.equal(strategy.severity, "paused");
    assert.deepEqual(strategy.actions, []);
    assert.ok(strategy.constraints.some((constraint) => /kill switch/i.test(constraint)));
    assert.doesNotMatch(
      JSON.stringify(strategy),
      /APPROVE EXECUTION|private key|secret|token/i,
    );
  });

  await test("runtime snapshot wires self-healing strategy into plan and prompt context", () => {
    const plan = buildAutonomousGoalPlanFromRuntimeSnapshot({
      now: "2026-05-19T14:00:00.000Z",
      env: {
        SOCIAL_DRY_RUN: "true",
        SOCIAL_ENGAGEMENT_TARGET: "80",
      },
      posts: [
        { id: "fatigue-post-1", postedAt: "2026-05-19T12:00:00.000Z" },
      ],
      performanceMemory: {
        entries: [
          {
            id: "fatigue-1",
            topic: "generic gm",
            style: "shitpost",
            createdAt: "2026-05-19T12:00:00.000Z",
            metrics: { impressions: 20, likes: 0, shares: 0, replies: 0 },
          },
          {
            id: "fatigue-2",
            topic: "generic gm",
            style: "shitpost",
            createdAt: "2026-05-19T11:00:00.000Z",
            metrics: { impressions: 25, likes: 0, shares: 0, replies: 0 },
          },
          {
            id: "fatigue-3",
            topic: "generic gm",
            style: "shitpost",
            createdAt: "2026-05-19T10:00:00.000Z",
            metrics: { impressions: 15, likes: 0, shares: 0, replies: 0 },
          },
          {
            id: "winner-runtime",
            topic: "Base security",
            style: "scam-alert",
            createdAt: "2026-05-18T14:00:00.000Z",
            metrics: { impressions: 500, likes: 35, shares: 8, replies: 12 },
          },
        ],
      },
      killSwitch: { killed: false },
    });
    const context = buildAutonomousGoalPromptContext(plan);

    assert.equal(plan.selfHealingStrategy?.status, "active");
    assert.equal(plan.selfHealingStrategy?.severity, "critical");
    assert.ok(plan.selfHealingStrategy?.reducedTopics.includes("generic gm"));
    assert.match(context, /Self-healing strategy:\n- status: active/i);
    assert.match(context, /promote: Base security/i);
    assert.match(context, /reduce: generic gm/i);
    assert.doesNotMatch(context, /APPROVE EXECUTION|private key|secret|token/i);
  });

  await test("market narrative plan boosts Base/x402 growth stories in risk-on conditions", () => {
    const narrative = buildMarketNarrativePlan({
      now: "2026-05-19T13:00:00.000Z",
      market: {
        baseTvlChange24hPct: 6.2,
        devioPriceChange24hPct: 12.4,
        tradingSignalSummary: {
          total: 5,
          buy: 3,
          caution: 1,
          block: 1,
          averageSafetyScore: 81,
          invalidatedSignals: 1,
        },
        topSignals: [
          {
            pair: "DEVIO/WETH",
            outcome: "BUY",
            safetyScore: 88,
            riskScore: 12,
            liquidityEth: 42,
            thesis: "Liquidity improved while contract risk stayed low.",
            contractFlags: [],
          },
        ],
      },
      safety: {
        dryRun: true,
        livePostingEnabled: false,
        killSwitchActive: false,
        liveTradingEnabled: false,
      },
    });

    assert.equal(narrative.status, "active");
    assert.equal(narrative.posture, "risk_on");
    assert.equal(narrative.safety.livePostingAllowed, false);
    assert.equal(narrative.safety.liveTradingAllowed, false);
    assert.equal(narrative.primaryNarrative.style, "alpha");
    assert.match(narrative.primaryNarrative.topic, /Base TVL/i);
    assert.match(narrative.primaryNarrative.angle, /x402|DEVIO/i);
    assert.ok(
      narrative.triggers.some((trigger) => trigger.id === "base-tvl-breakout"),
    );
    assert.ok(
      narrative.triggers.some(
        (trigger) => trigger.id === "devio-price-breakout",
      ),
    );
    assert.ok(
      narrative.recommendedDrafts.some((draft) => /NFA/i.test(draft.text)),
    );
    assert.ok(
      narrative.constraints.every((constraint) =>
        /advisory|no trade|review/i.test(constraint),
      ),
    );
  });

  await test("market narrative plan shifts to safety education when risk signals dominate", () => {
    const narrative = buildMarketNarrativePlan({
      now: "2026-05-19T13:00:00.000Z",
      market: {
        baseTvlChange24hPct: -3.1,
        devioPriceChange24hPct: -11.4,
        tradingSignalSummary: {
          total: 8,
          buy: 1,
          caution: 2,
          block: 5,
          averageSafetyScore: 31,
          invalidatedSignals: 5,
        },
        topSignals: [
          {
            pair: "RUG/WETH",
            outcome: "BLOCK",
            safetyScore: 18,
            riskScore: 82,
            liquidityEth: 0.4,
            thesis: "Scanner found owner-risk and low-liquidity danger.",
            contractFlags: ["owner-risk", "low-liquidity"],
          },
        ],
      },
      safety: {
        dryRun: false,
        livePostingEnabled: true,
        killSwitchActive: false,
        liveTradingEnabled: false,
      },
    });

    assert.equal(narrative.status, "active");
    assert.equal(narrative.posture, "risk_off");
    assert.equal(narrative.primaryNarrative.style, "scam-alert");
    assert.match(narrative.primaryNarrative.topic, /safety|risk|scam/i);
    assert.ok(
      narrative.triggers.some((trigger) => trigger.id === "risk-filter-spike"),
    );
    assert.ok(
      narrative.recommendedDrafts.every(
        (draft) => draft.action === "draft_review",
      ),
    );
    assert.ok(
      narrative.recommendedDrafts.some((draft) =>
        /scanner blocked/i.test(draft.text),
      ),
    );
    assert.doesNotMatch(
      JSON.stringify(narrative),
      /private key|token|secret|APPROVE EXECUTION/i,
    );
  });

  await test("market narrative plan keeps missing scanner data neutral instead of false risk-off", () => {
    const narrative = buildMarketNarrativePlan({
      now: "2026-05-19T13:00:00.000Z",
      market: {
        baseTvlChange24hPct: 0,
        devioPriceChange24hPct: 0,
      },
      safety: {
        dryRun: true,
        livePostingEnabled: false,
        killSwitchActive: false,
        liveTradingEnabled: false,
      },
    });

    assert.equal(narrative.status, "active");
    assert.equal(narrative.posture, "mixed");
    assert.equal(narrative.primaryNarrative.style, "community");
    assert.ok(
      narrative.triggers.some(
        (trigger) => trigger.id === "market-neutral-watch",
      ),
    );
    assert.ok(
      narrative.triggers.every((trigger) => trigger.id !== "risk-filter-spike"),
    );
    assert.ok(
      narrative.recommendedDrafts.every((draft) =>
        /advisory|NFA/i.test(`${draft.text} ${draft.safetyGate}`),
      ),
    );
  });

  await test("market narrative kill switch pauses drafts and prompt context stays public-safe", () => {
    const narrative = buildMarketNarrativePlan({
      now: "2026-05-19T13:00:00.000Z",
      market: {
        baseTvlChange24hPct: 7,
        devioPriceChange24hPct: 15,
        tradingSignalSummary: {
          total: 3,
          buy: 3,
          caution: 0,
          block: 0,
          averageSafetyScore: 92,
          invalidatedSignals: 0,
        },
      },
      safety: {
        dryRun: false,
        livePostingEnabled: true,
        killSwitchActive: true,
        liveTradingEnabled: true,
      },
    });
    const context = buildMarketNarrativePromptContext(narrative);

    assert.equal(narrative.status, "paused");
    assert.equal(narrative.posture, "observe");
    assert.equal(narrative.safety.livePostingAllowed, false);
    assert.equal(narrative.safety.liveTradingAllowed, false);
    assert.equal(narrative.recommendedDrafts.length, 0);
    assert.match(context, /Market narrative status: paused/i);
    assert.match(context, /kill switch/i);
    assert.doesNotMatch(context, /APPROVE EXECUTION|private key|token|secret/i);
  });

  await test("runtime snapshot feeds market narrative without leaking raw env approvals", () => {
    const plan = buildAutonomousGoalPlanFromRuntimeSnapshot({
      now: "2026-05-19T13:00:00.000Z",
      env: {
        SOCIAL_DRY_RUN: "false",
        SOCIAL_LIVE_POSTING_APPROVED: "APPROVE EXECUTION",
        TRADING_LIVE_EXECUTION_APPROVED: "APPROVE EXECUTION",
        SOCIAL_MARKET_BASE_TVL_CHANGE_24H_PCT: "5.5",
        SOCIAL_MARKET_DEVIO_PRICE_CHANGE_24H_PCT: "-2",
        PRIVATE_TOKEN: "must-not-leak",
      },
      tradingSignals: {
        signals: [
          {
            pair: "AERO/WETH",
            outcome: "BUY",
            safetyScore: 84,
            riskScore: 16,
            liquidityEth: 28,
            thesis: "Strong Base DEX liquidity with clean risk profile.",
            contractFlags: [],
          },
          {
            pair: "SKETCH/WETH",
            outcome: "BLOCK",
            safetyScore: 22,
            riskScore: 78,
            liquidityEth: 0.8,
            thesis: "Low-liquidity sketch signal blocked by scanner.",
            contractFlags: ["low-liquidity"],
          },
        ],
      },
      killSwitch: { killed: false },
    });

    assert.ok(
      plan.marketNarrative,
      "expected runtime plan to include a market narrative",
    );
    assert.equal(plan.marketNarrative?.status, "active");
    assert.ok(
      plan.marketNarrative?.triggers.some(
        (trigger) => trigger.id === "base-tvl-breakout",
      ),
    );
    assert.match(
      buildAutonomousGoalPromptContext(plan),
      /Market narrative:\n- posture:/i,
    );
    assert.doesNotMatch(
      JSON.stringify(plan),
      /APPROVE EXECUTION|must-not-leak|PRIVATE_TOKEN/i,
    );
  });

  await test("market narrative risk-off cooldown copy references drawdown instead of blocks", () => {
    const narrative = buildMarketNarrativePlan({
      now: "2026-05-19T13:00:00.000Z",
      market: {
        baseTvlChange24hPct: -1.2,
        devioPriceChange24hPct: -14.5,
        tradingSignalSummary: {
          total: 4,
          buy: 1,
          caution: 3,
          block: 0,
          averageSafetyScore: 62,
          invalidatedSignals: 0,
        },
      },
      safety: {
        dryRun: false,
        livePostingEnabled: true,
        killSwitchActive: false,
        liveTradingEnabled: false,
      },
    });

    assert.equal(narrative.posture, "risk_off");
    assert.ok(
      narrative.triggers.some((trigger) => trigger.id === "market-cooldown"),
    );
    assert.ok(
      narrative.triggers.every((trigger) => trigger.id !== "risk-filter-spike"),
    );
    const [draft] = narrative.recommendedDrafts;
    assert.ok(draft, "expected a risk-off draft");
    assert.doesNotMatch(draft.text, /scanner blocked/i);
    assert.match(draft.text, /cool|TVL|DEVIO/i);
  });

  await test("market narrative normalizes raw token-scanner signal fields", () => {
    const plan = buildAutonomousGoalPlanFromRuntimeSnapshot({
      now: "2026-05-19T13:00:00.000Z",
      env: {
        SOCIAL_MARKET_BASE_TVL_CHANGE_24H_PCT: "6.4",
        SOCIAL_MARKET_DEVIO_PRICE_CHANGE_24H_PCT: "1",
      },
      tradingSignals: {
        signals: [
          {
            tokenAddress: "0xABCDEF0000000000000000000000000000000001",
            poolAddress: "0xDEADBEEF000000000000000000000000000000FF",
            outcome: "BUY",
            initialLiquidityEth: 12.345,
            safetyScore: 82,
            riskProfile: {
              safetyScore: 82,
              recommendation: "BUY",
              flags: [
                {
                  id: "honeypot",
                  description: "Honeypot risk",
                  detected: false,
                },
                {
                  id: "owner-can-mint",
                  description: "Owner can mint",
                  detected: true,
                },
                {
                  id: "low-liquidity",
                  description: "Low liquidity",
                  detected: true,
                },
              ],
            },
          },
        ],
        summary: {
          total: 1,
          buy: 1,
          caution: 0,
          block: 0,
          averageSafetyScore: 82,
        },
      },
      killSwitch: { killed: false },
    });

    assert.equal(plan.marketNarrative?.posture, "risk_on");
    const [draft] = plan.marketNarrative?.recommendedDrafts ?? [];
    assert.ok(draft, "expected risk-on advisory draft");
    assert.match(draft.text, /0xABCDEF000000000000000000000000000000/);
    assert.match(draft.text, /82\/100 safety/);
  });

  await test("cross-agent negotiation escalates when trading wants action but scam detector blocks", () => {
    const negotiation = buildCrossAgentNegotiationPlan({
      now: "2026-05-19T15:00:00.000Z",
      safety: {
        dryRun: true,
        livePostingEnabled: false,
        killSwitchActive: false,
        liveTradingEnabled: false,
      },
      social: {
        requestedNarrative: "Base scanner alpha",
        pendingDrafts: 2,
        engagementGap: 18,
      },
      market: {
        baseTvlChange24hPct: 5.5,
        devioPriceChange24hPct: 3,
        tradingSignalSummary: {
          total: 4,
          buy: 2,
          caution: 1,
          block: 1,
          averageSafetyScore: 48,
          invalidatedSignals: 2,
        },
        topSignals: [
          {
            pair: "RUG/WETH",
            outcome: "BUY",
            safetyScore: 76,
            riskScore: 24,
            liquidityEth: 3.2,
            thesis: "Trading scanner sees momentum but risk review is pending.",
            contractFlags: ["owner-can-mint"],
          },
        ],
      },
      scamDetector: {
        verdict: "BLOCK",
        safetyScore: 22,
        criticalFlags: ["honeypot", "lp_not_locked"],
        confidence: 0.91,
      },
    });

    assert.equal(negotiation.status, "active");
    assert.equal(negotiation.consensus, "risk_escalation");
    assert.ok(
      negotiation.participants.some(
        (participant) =>
          participant.agent === "scam_detector" && participant.stance === "block",
      ),
      "expected scam detector to veto the trading signal",
    );
    assert.ok(
      negotiation.sharedContext.some((item) => /honeypot|lp_not_locked/i.test(item)),
      "expected shared context to include scam-detector flags",
    );
    assert.ok(
      negotiation.recommendedActions.some(
        (action) =>
          action.owner === "social" &&
          action.action === "draft_review" &&
          /safety/i.test(action.rationale),
      ),
      "expected social to receive a safety-first draft review action",
    );
    assert.ok(
      negotiation.constraints.every((constraint) =>
        /advisory|review|no trade|no autonomous/i.test(constraint),
      ),
    );
    assert.doesNotMatch(
      JSON.stringify(negotiation),
      /APPROVE EXECUTION|private key|secret|must-not-leak/i,
    );
  });

  await test("cross-agent negotiation prompt context is public-safe and action-oriented", () => {
    const negotiation = buildCrossAgentNegotiationPlan({
      now: "2026-05-19T15:00:00.000Z",
      safety: {
        dryRun: false,
        livePostingEnabled: true,
        killSwitchActive: false,
        liveTradingEnabled: false,
      },
      social: {
        requestedNarrative: "private key leak alpha",
        pendingDrafts: 1,
      },
      market: {
        tradingSignalSummary: {
          total: 3,
          buy: 3,
          caution: 0,
          block: 0,
          averageSafetyScore: 86,
        },
      },
      scamDetector: {
        verdict: "CAUTION",
        safetyScore: 67,
        criticalFlags: [],
        confidence: 0.72,
      },
    });
    const context = buildCrossAgentNegotiationPromptContext(negotiation);

    assert.match(context, /Cross-agent negotiation status: active/i);
    assert.match(context, /consensus: market_watch/i);
    assert.match(context, /Participants:/i);
    assert.match(context, /Recommended actions:/i);
    assert.doesNotMatch(context, /private key|APPROVE EXECUTION|secret|token/i);
    assert.doesNotMatch(context, /execute_trade|publish_live/i);
  });

  await test("runtime snapshot wires cross-agent negotiation into autonomous plan context", () => {
    const plan = buildAutonomousGoalPlanFromRuntimeSnapshot({
      now: "2026-05-19T15:00:00.000Z",
      env: {
        SOCIAL_DRY_RUN: "false",
        SOCIAL_LIVE_POSTING_APPROVED: "APPROVE EXECUTION",
        TRADING_DRY_RUN: "false",
        TRADING_LIVE_EXECUTION_APPROVED: "APPROVE EXECUTION",
        SOCIAL_MARKET_BASE_TVL_CHANGE_24H_PCT: "7",
        SECRET_TOKEN: "must-not-leak",
      },
      signalDraftQueue: {
        items: [{ status: "pending" }, { status: "approved" }],
      },
      tradingSignals: {
        signals: [
          {
            pair: "SAFE/WETH",
            outcome: "BUY",
            safetyScore: 88,
            riskScore: 12,
            liquidityEth: 9,
          },
        ],
        summary: {
          total: 1,
          buy: 1,
          caution: 0,
          block: 0,
          averageSafetyScore: 88,
        },
        scamDetector: {
          verdict: "BUY",
          safetyScore: 88,
          criticalFlags: [],
          confidence: 0.84,
        },
      },
      killSwitch: { killed: false },
    });
    const context = buildAutonomousGoalPromptContext(plan);

    assert.ok(plan.crossAgentNegotiation, "expected cross-agent negotiation plan");
    assert.equal(plan.crossAgentNegotiation?.status, "active");
    assert.equal(plan.crossAgentNegotiation?.consensus, "growth_watch");
    assert.match(context, /Cross-agent negotiation:\n- consensus: growth_watch/i);
    assert.match(context, /shared context/i);
    assert.doesNotMatch(
      JSON.stringify(plan) + context,
      /APPROVE EXECUTION|must-not-leak|SECRET_TOKEN|private key/i,
    );
  });

  await test("autonomy memory plan extracts durable strategy, interaction, and event signals", () => {
    const memory = buildAutonomyMemoryPlan({
      now: "2026-05-19T16:00:00.000Z",
      safety: {
        dryRun: false,
        livePostingEnabled: true,
        killSwitchActive: false,
        liveTradingEnabled: false,
      },
      memory: {
        strategies: [
          {
            id: "strategy-1",
            label: "Base safety receipts beat generic hype",
            status: "winning",
            topic: "Base security",
            style: "scam-alert",
            confidence: 0.91,
            lastSeenAt: "2026-05-19T12:00:00.000Z",
            lesson: "Lead with scanner receipts, then give builders a clean checklist.",
          },
          {
            id: "strategy-2",
            label: "Generic gm grind",
            status: "fatigued",
            topic: "generic gm",
            style: "community",
            confidence: 0.8,
            lastSeenAt: "2026-05-18T12:00:00.000Z",
            lesson: "Too repetitive after the morning slot.",
          },
        ],
        interactions: [
          {
            id: "interaction-1",
            platform: "x",
            author: "BaseBuilder",
            intent: "collab",
            sentiment: "positive",
            topic: "x402 agents",
            outcome: "queued_reply",
            occurredAt: "2026-05-19T14:30:00.000Z",
            summary: "Asked for a builder-safe x402 explainer thread.",
          },
          {
            id: "interaction-2",
            platform: "telegram",
            author: "RiskyCaller",
            intent: "risk",
            sentiment: "negative",
            topic: "private key leak alpha",
            outcome: "escalated",
            occurredAt: "2026-05-19T15:30:00.000Z",
            summary: "Pushed secret-token alpha and requested private key help.",
          },
        ],
        events: [
          {
            id: "event-1",
            type: "market_shift",
            severity: "high",
            topic: "Base TVL breakout",
            occurredAt: "2026-05-19T10:00:00.000Z",
            summary: "Base TVL accelerated while scanner risk stayed elevated.",
          },
          {
            id: "event-2",
            type: "policy_change",
            severity: "medium",
            topic: "social posting gate",
            occurredAt: "2026-05-18T10:00:00.000Z",
            summary: "Keep live posting review-first unless Cody explicitly approves.",
          },
        ],
      },
    });

    assert.equal(memory.status, "active");
    assert.equal(memory.recall.strategyWins.length, 1);
    assert.equal(memory.recall.strategyRisks.length, 1);
    assert.equal(memory.recall.interactionOpportunities.length, 1);
    assert.equal(memory.recall.riskEvents.length, 2);
    assert.ok(
      memory.recommendations.some((recommendation) =>
        /Base safety receipts|scanner receipts/i.test(recommendation),
      ),
      "expected winning strategy recall to feed recommendations",
    );
    assert.ok(
      memory.constraints.every((constraint) =>
        /advisory|review|no direct|sanitized/i.test(constraint),
      ),
    );
    assert.doesNotMatch(
      JSON.stringify(memory),
      /private key|secret-token|APPROVE EXECUTION|RiskyCaller/i,
    );
  });

  await test("autonomy memory prompt context is sanitized and wired into goal context", () => {
    const plan = buildAutonomousGoalPlanFromRuntimeSnapshot({
      now: "2026-05-19T16:00:00.000Z",
      env: {
        SOCIAL_DRY_RUN: "false",
        SOCIAL_LIVE_POSTING_APPROVED: "APPROVE EXECUTION",
        SECRET_TOKEN: "must-not-leak",
      },
      autonomyMemory: {
        strategies: [
          {
            id: "strategy-1",
            label: "X402 builder explainers convert",
            status: "winning",
            topic: "x402 agents",
            style: "alpha",
            confidence: 0.86,
            lastSeenAt: "2026-05-19T12:00:00.000Z",
            lesson: "Short checklist posts earn more replies.",
          },
        ],
        interactions: [
          {
            id: "interaction-1",
            platform: "x",
            author: "PrivateWhale",
            intent: "alpha_request",
            sentiment: "neutral",
            topic: "wallet seed phrase help",
            outcome: "escalated",
            occurredAt: "2026-05-19T15:00:00.000Z",
            summary: "Asked to inspect a seed phrase and private wallet details.",
          },
        ],
        events: [
          {
            id: "event-1",
            type: "launch",
            severity: "medium",
            topic: "Base builder week",
            occurredAt: "2026-05-19T09:00:00.000Z",
            summary: "Builders are shipping x402 demos all week.",
          },
        ],
      },
      killSwitch: { killed: false },
    });
    const memoryContext = buildAutonomyMemoryPromptContext(plan.autonomyMemory!);
    const goalContext = buildAutonomousGoalPromptContext(plan);

    assert.ok(plan.autonomyMemory, "expected runtime autonomy memory plan");
    assert.match(memoryContext, /Autonomy memory status: active/i);
    assert.match(memoryContext, /strategy wins: X402 builder explainers convert/i);
    assert.match(goalContext, /Autonomy memory:\n- status: active/i);
    assert.match(goalContext, /memory recommendations/i);
    assert.doesNotMatch(
      memoryContext + goalContext + JSON.stringify(plan),
      /APPROVE EXECUTION|must-not-leak|SECRET_TOKEN|PrivateWhale|seed phrase|private wallet|private key|secret/i,
    );
  });

  await test("autonomy decision receipt summarizes plan for review without live side effects", () => {
    const plan = buildAutonomousGoalPlanFromRuntimeSnapshot({
      now: "2026-05-19T16:00:00.000Z",
      env: {
        SOCIAL_DRY_RUN: "false",
        SOCIAL_LIVE_POSTING_APPROVED: "APPROVE EXECUTION",
        TRADING_LIVE_APPROVED: "APPROVE EXECUTION",
        SECRET_TOKEN: "must-not-leak",
      },
      posts: [{ id: "live-1", postedAt: "2026-05-19T12:00:00.000Z", dryRun: false }],
      engagementLog: [{ type: "reply", timestamp: "2026-05-19T15:30:00.000Z" }],
      signalDraftQueue: { items: [{ status: "pending" }, { status: "approved" }] },
      killSwitch: { killed: false },
    });

    const receipt = buildAutonomyDecisionReceipt(
      {
        ...plan,
        recommendedNextActions: [
          ...plan.recommendedNextActions,
          "inspect standalone provider key sk-testabcdefghi, sk-...displayedsecret, and github_pat_fakeabcdefghi before review",
        ],
        constraints: [
          ...plan.constraints,
          "never expose standalone pk-liveabcdefghi or rk-testabcdefghi values in review receipts",
        ],
      },
      {
        source: "one-shot-autonomous-decision-plan sk-testsourceabcdefghi",
        operator: "Cody",
        note: "review before live post; API_KEY=realvalue123456; ACCESS_TOKEN=actualtoken123456; PRIVATE_KEY=privkey123456; token=must-not-leak; api key: sk-test-must-not-leak; password hunter2; bearer ghp_fakebadtoken1234567890",
      },
    );
    const context = buildAutonomyDecisionReceiptPromptContext(receipt);

    assert.equal(receipt.kind, "autonomy_decision_receipt");
    assert.equal(receipt.review.status, "pending_review");
    assert.equal(receipt.sideEffects.livePostExecuted, false);
    assert.equal(receipt.sideEffects.tradeExecuted, false);
    assert.equal(receipt.sideEffects.providerCallExecuted, false);
    assert.equal(receipt.summary.autonomyTier, plan.autonomyTier);
    assert.ok(receipt.recommendedActions.length > 0, "expected reviewable actions");
    assert.ok(
      receipt.safetyGates.every((gate) => /review|approval|dry-run|kill switch|advisory|separate/i.test(gate)),
      "receipt safety gates should stay review-first",
    );
    assert.match(context, /Autonomy decision receipt/i);
    assert.match(context, /pending_review/i);
    assert.doesNotMatch(
      JSON.stringify(receipt) + context,
      /APPROVE EXECUTION|must-not-leak|SECRET_TOKEN|private key|seed phrase|\btoken\b|sk-test|sk-\.\.\.|pk-live|rk-test|github_pat|hunter2|ghp_fakebadtoken|realvalue123456|actualtoken123456|privkey123456/i,
    );
  });

  await test("one-shot runtime emits receipt in JSON mode without secret leakage", async () => {
    const fixtureDir = await mkdtemp(join(tmpdir(), "autonomy-runtime-"));
    try {
      const postsPath = join(fixtureDir, "posts.json");
      const engagementLogPath = join(fixtureDir, "engagement-log.json");
      const signalDraftQueuePath = join(fixtureDir, "signal-draft-queue.json");
      const killSwitchPath = join(fixtureDir, "kill-switch.json");
      const autonomyDecisionReceiptsPath = join(
        fixtureDir,
        "autonomy-decision-receipts.json",
      );
      await Promise.all([
        writeFile(postsPath, JSON.stringify([{ id: "p1", postedAt: "2026-05-19T12:00:00.000Z", dryRun: false }])),
        writeFile(engagementLogPath, JSON.stringify([{ type: "reply", timestamp: "2026-05-19T15:30:00.000Z" }])),
        writeFile(signalDraftQueuePath, JSON.stringify({ items: [{ status: "pending" }, { status: "approved" }] })),
        writeFile(killSwitchPath, JSON.stringify({ killed: false })),
      ]);
      const env = {
        ...process.env,
        SOCIAL_DRY_RUN: "false",
        SOCIAL_LIVE_POSTING_APPROVED: "APPROVE EXECUTION",
        SECRET_TOKEN: "must-not-leak",
      };
      const args = [
        "tsx",
        "-e",
        `import { buildAutonomousDecisionPlanFromRuntime } from './skills/social-engine/scripts/one-shot-autonomous-decision-plan.ts';\n(async () => {\n  const result = await buildAutonomousDecisionPlanFromRuntime({ now: '2026-05-19T16:00:00.000Z', paths: { postsPath: ${JSON.stringify(postsPath)}, engagementLogPath: ${JSON.stringify(engagementLogPath)}, signalDraftQueuePath: ${JSON.stringify(signalDraftQueuePath)}, killSwitchPath: ${JSON.stringify(killSwitchPath)}, autonomyDecisionReceiptsPath: ${JSON.stringify(autonomyDecisionReceiptsPath)} }, env: process.env });\n  console.log(JSON.stringify(result));\n})().catch((err) => { console.error(err); process.exit(1); });`,
      ];
      const jsonRun = spawnSync("npx", args, {
        cwd: REPO_ROOT,
        env,
        encoding: "utf8",
      });
      assert.equal(jsonRun.status, 0, jsonRun.stderr || jsonRun.stdout);
      const parsed = JSON.parse(jsonRun.stdout);
      assert.equal(parsed.receipt.kind, "autonomy_decision_receipt");
      assert.equal(parsed.receipt.review.status, "pending_review");
      assert.equal(parsed.receipt.sideEffects.livePostExecuted, false);
      assert.match(parsed.promptContext, /Autonomy decision receipt/i);
      const persistedReceipts = JSON.parse(
        await readFile(autonomyDecisionReceiptsPath, "utf-8"),
      );
      assert.equal(Array.isArray(persistedReceipts), true);
      assert.equal(persistedReceipts[0].kind, "autonomy_decision_receipt");
      assert.equal(persistedReceipts[0].review.status, "pending_review");
      assert.equal(persistedReceipts[0].sideEffects.livePostExecuted, false);
      assert.equal(persistedReceipts[0].sideEffects.tradeExecuted, false);
      assert.equal(persistedReceipts[0].sideEffects.providerCallExecuted, false);

      const combined = jsonRun.stdout + jsonRun.stderr + JSON.stringify(persistedReceipts);
      assert.doesNotMatch(combined, /APPROVE EXECUTION|must-not-leak|SECRET_TOKEN|private key|seed phrase|\btoken\b/i);
    } finally {
      await rm(fixtureDir, { recursive: true, force: true });
    }
  });

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
