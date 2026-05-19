/**
 * Social Engine — Autonomous Decision Engine Tests
 *
 * Step 6 / Phase 30: autonomous daily + weekly content goal-setting.
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-autonomous-decision-engine.ts
 */

import assert from "node:assert/strict";
import {
  buildAutonomousGoalPlan,
  buildAutonomousGoalPromptContext,
  buildAutonomousGoalPlanFromRuntimeSnapshot,
  buildSleepWakeSchedule,
  type AutonomousDecisionInput,
} from "../scripts/autonomous-decision-engine.js";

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

function baseInput(overrides: Partial<AutonomousDecisionInput> = {}): AutonomousDecisionInput {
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
    assert.ok(plan.constraints.some((constraint) => /kill switch/i.test(constraint)));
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
    assert.ok(schedule.constraints.every((constraint) => /advisory|no direct platform write/i.test(constraint)));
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
      plan.recommendedNextActions.some((action) => /reduce posting/i.test(action)),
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
          windows: [{ id: "dead-zone", startHour: 2, endHour: 5, weight: 0.25 }],
        },
      }),
    );

    const growthGoal = plan.dailyGoals.find((goal) => goal.id === "daily-growth-posts");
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
      schedule.constraints.some((constraint) => /invalid timezone/i.test(constraint)),
      "expected invalid timezone to become an advisory constraint",
    );
  });

  await test("default sleep/wake windows cover every local hour", () => {
    for (let hour = 0; hour < 24; hour++) {
      const schedule = buildSleepWakeSchedule({
        now: `2026-05-18T${String(hour).padStart(2, "0")}:00:00.000Z`,
        timezone: "UTC",
      });

      assert.ok(schedule.currentWindow, `expected a default window for hour ${hour}`);
      assert.doesNotMatch(schedule.recommendation, /default neutral window/i);
    }
  });

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
