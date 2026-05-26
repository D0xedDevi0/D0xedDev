import { strict as assert } from "node:assert";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  buildAdminSocialMetricsData,
  type AdminSocialMetricsSource,
} from "../app/api/admin/social/metrics/metrics-model";

const now = new Date("2026-05-26T15:00:00.000Z");
const tmp = mkdtempSync(join(tmpdir(), "d0xeddev-autonomy-receipts-"));
const receiptsPath = join(tmp, "autonomy-decision-receipts.json");

try {
  writeFileSync(
    receiptsPath,
    JSON.stringify(
      [
        {
          kind: "autonomy_decision_receipt",
          generatedAt: "2026-05-26T14:59:00.000Z",
          source: "one-shot-autonomous-decision-plan API_KEY=must-not-leak",
          summary: {
            planStatus: "active",
            autonomyTier: "review_first",
            sleepWakeState: "active_window",
            dailyGoalCount: 3,
            weeklyGoalCount: 2,
            recommendedActionCount: 4,
          },
          review: {
            status: "pending_review",
            requiredReviewer: "admin",
            note: "APPROVE EXECUTION should never leak",
          },
          sideEffects: {
            livePostExecuted: false,
            tradeExecuted: false,
            providerCallExecuted: false,
          },
          recommendedActions: [
            "Rotate into Base x402 safety education.",
            "Use token=supersecret only in test fixture.",
          ],
          constraints: ["No live writes without approval."],
        },
        {
          kind: "not_autonomy_receipt",
          generatedAt: "2026-05-26T14:58:00.000Z",
        },
      ],
      null,
      2,
    ),
  );

  const source: AdminSocialMetricsSource = {
    posts: [],
    engagementLog: [],
    performanceMemory: {},
    watchlist: {},
    killSwitch: { killed: false },
    circuitBreaker: { tripped: false },
    autonomyDecisionReceiptsPath: receiptsPath,
    env: {
      SOCIAL_DRY_RUN: "true",
      SOCIAL_ENABLE_SCHEDULED_POSTS: "false",
      SOCIAL_ENABLE_MENTION_LISTENER: "true",
    },
    now,
  };

  const metrics = buildAdminSocialMetricsData(source);

  assert.equal(metrics.autonomy.receipts.total, 1);
  assert.equal(metrics.autonomy.receipts.pendingReview, 1);
  assert.equal(metrics.autonomy.receipts.latest?.kind, "autonomy_decision_receipt");
  assert.equal(metrics.autonomy.receipts.latest?.review.status, "pending_review");
  assert.equal(metrics.autonomy.receipts.latest?.sideEffects.livePostExecuted, false);
  assert.equal(metrics.autonomy.receipts.latest?.sideEffects.tradeExecuted, false);
  assert.equal(metrics.autonomy.receipts.latest?.sideEffects.providerCallExecuted, false);
  assert.equal(metrics.autonomy.receipts.latest?.summary.dailyGoalCount, 3);
  assert.deepEqual(metrics.autonomy.receipts.latest?.recommendedActions, [
    "Rotate into Base x402 safety education.",
    "Use credential detail.",
  ]);

  const serialized = JSON.stringify(metrics.autonomy);
  for (const forbidden of [
    "must-not-leak",
    "APPROVE EXECUTION",
    "supersecret",
    "API_KEY=",
    "token=",
  ]) {
    assert.equal(
      serialized.includes(forbidden),
      false,
      `autonomy metrics leaked ${forbidden}`,
    );
  }
  console.log("admin social autonomy receipt checks passed");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
