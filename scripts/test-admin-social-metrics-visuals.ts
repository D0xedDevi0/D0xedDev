import { strict as assert } from "node:assert";
import {
  buildAdminSocialMetricsData,
  type AdminSocialMetricsSource,
} from "../app/api/admin/social/metrics/metrics-model";

const now = new Date("2026-05-18T10:30:00.000Z");
const source: AdminSocialMetricsSource = {
  posts: [
    {
      id: "dry-run-twitter",
      tweetId: "dry-run-twitter",
      text: "GM builders — shipping Base-blue visuals.",
      style: "alpha",
      platform: "twitter",
      dryRun: true,
      postedAt: "2026-05-18T10:00:00.000Z",
      visualPlan: {
        shouldGenerate: false,
        mode: "dry-run",
        reason:
          "SOCIAL_DRY_RUN is true; dry-run visual generation is planned but not executed.",
        prompt:
          "D0xedDev / DEVIO branded social image. Palette: Base blue #0052FF, electric blue #0000FF.",
        aspectRatio: "landscape",
        platform: "twitter",
      },
    },
  ],
  engagementLog: [],
  performanceMemory: {},
  watchlist: {},
  killSwitch: { killed: false },
  circuitBreaker: { tripped: false },
  env: {
    TWITTER_USERNAME: "D0xedDevi0",
    SOCIAL_DRY_RUN: "true",
    SOCIAL_ENABLE_SCHEDULED_POSTS: "false",
    SOCIAL_ENABLE_MENTION_LISTENER: "true",
    SOCIAL_MENTION_POLL_INTERVAL_MINUTES: "3",
  },
  now,
};

const metrics = buildAdminSocialMetricsData(source);
const latest = metrics.posting.latest[0];

assert.equal(metrics.visual.totalPlanned, 1);
assert.equal(metrics.visual.byMode["dry-run"], 1);
assert.equal(metrics.visual.latest[0].mode, "dry-run");
assert.equal(metrics.visual.latest[0].aspectRatio, "landscape");
assert.equal(metrics.visual.latest[0].prompt?.includes("#0052FF"), true);
assert.equal(latest.visualPlan?.mode, "dry-run");
assert.equal(latest.visualPlan?.prompt?.includes("D0xedDev"), true);
assert.equal(latest.visualPlan?.reason?.includes("SOCIAL_DRY_RUN"), true);
assert.equal(metrics.learning.report.adminOnly.modelStatus, "unknown");

console.log("admin social metrics visual planner checks passed");
