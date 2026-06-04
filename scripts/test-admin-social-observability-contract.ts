import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";

import {
  buildAdminSocialMetricsData,
  type AdminSocialMetricsSource,
} from "../app/api/admin/social/metrics/metrics-model";

const now = new Date("2026-05-30T20:00:00.000Z");
const source: AdminSocialMetricsSource = {
  posts: [
    {
      id: "post-fresh",
      tweetId: "post-fresh",
      platformPostIds: { twitter: "tw-fresh" },
      text: "Fresh live metrics are feeding DEVIO's social loop.",
      topic: "Base agents",
      style: "alpha",
      platform: "twitter",
      dryRun: false,
      postedAt: "2026-05-30T19:30:00.000Z",
      metricsSyncedAt: "2026-05-30T19:55:00.000Z",
      metrics: { impressions: 1440, likes: 88, shares: 13, replies: 7 },
      abTest: {
        testId: "ab-20260530-base-agents",
        variantId: "variant-alpha",
        variant: "A",
        resultRecordedAt: "2026-05-30T19:56:00.000Z",
      },
    },
    {
      id: "post-zero-sync",
      tweetId: "post-zero-sync",
      text: "Synced zero metrics should still count as synced observability.",
      topic: "Zero metric sync",
      style: "community",
      platform: "twitter",
      dryRun: false,
      postedAt: "2026-05-30T19:10:00.000Z",
      metricsSyncedAt: "2026-05-30T19:59:00.000Z",
      metrics: { impressions: 0, likes: 0, shares: 0, replies: 0 },
    },
    {
      id: "post-unsynced-ab",
      tweetId: "post-unsynced-ab",
      text: "Needs metrics before A/B result records.",
      topic: "DEVIO ops",
      style: "community",
      platform: "twitter",
      dryRun: false,
      postedAt: "2026-05-30T18:30:00.000Z",
      abTest: {
        testId: "ab-20260530-devio-ops",
        variantId: "variant-community",
        variant: "B",
      },
    },
    {
      id: "post-dry-run",
      tweetId: "post-dry-run",
      text: "Dry run should not count as live synced metrics.",
      topic: "Dry run",
      style: "shitpost",
      platform: "twitter",
      dryRun: true,
      postedAt: "2026-05-30T17:30:00.000Z",
      metricsSyncedAt: "2026-05-30T18:00:00.000Z",
      metrics: { impressions: 100, likes: 5, shares: 1, replies: 1 },
      abTest: {
        testId: "ab-dry-run",
        variantId: "variant-dry",
        variant: "A",
        resultRecordedAt: "2026-05-30T18:05:00.000Z",
      },
    },
  ],
  engagementLog: [],
  performanceMemory: {
    updatedAt: "2026-05-30T19:57:00.000Z",
    lastRefreshAt: "2026-05-30T19:58:00.000Z",
    lastLiveSyncAt: "2026-05-30T19:55:00.000Z",
    lastRefreshStatus: "live",
    entries: [
      {
        id: "post-fresh",
        topic: "Base agents",
        style: "alpha",
        createdAt: "2026-05-30T19:30:00.000Z",
        source: "posted-tweets.json",
        metrics: { impressions: 1440, likes: 88, shares: 13, replies: 7 },
      },
    ],
  },
  watchlist: {},
  killSwitch: { killed: false },
  circuitBreaker: { tripped: false },
  env: {
    SOCIAL_DRY_RUN: "false",
    SOCIAL_ENABLE_SCHEDULED_POSTS: "true",
    SOCIAL_ENABLE_MENTION_LISTENER: "true",
    SOCIAL_MENTION_POLL_INTERVAL_MINUTES: "3",
  },
  now,
};

const metrics = buildAdminSocialMetricsData(source);
const dashboardSource = readFileSync("app/admin/social/page.tsx", "utf-8");

assert.equal(metrics.observability.metricsSync.lastSyncedAt, "2026-05-30T19:59:00.000Z");
assert.equal(metrics.observability.metricsSync.syncedLivePosts, 2);
assert.equal(metrics.observability.metricsSync.pendingLivePosts, 1);
assert.equal(metrics.observability.metricsSync.dryRunSyncedPosts, 1);
assert.equal(metrics.observability.metricsSync.learningStatus, "live");
assert.equal(metrics.observability.metricsSync.learningSampleSize, 1);
assert.equal(metrics.observability.feedbackLoop.status, "learning-live");
assert.equal(metrics.observability.feedbackLoop.actionLabel, "Use live winners in next prompts");
assert.deepEqual(metrics.observability.feedbackLoop.leanStyles, ["alpha"]);
assert.deepEqual(metrics.observability.feedbackLoop.leanTopics, ["Base agents"]);
assert.equal(metrics.observability.feedbackLoop.promptContext.includes("Recent winning styles: alpha"), true);
assert.equal(metrics.observability.feedbackLoop.weeklyRecommendations.length, 3);
assert.equal(metrics.observability.feedbackLoop.weeklyRecommendations[0].includes("alpha"), true);
assert.equal(metrics.observability.abTesting.total, 3);
assert.equal(metrics.observability.abTesting.recorded, 2);
assert.equal(metrics.observability.abTesting.pending, 1);
assert.equal(metrics.observability.abTesting.latestRecordedAt, "2026-05-30T19:56:00.000Z");
assert.deepEqual(metrics.observability.abTesting.byVariant, { A: 2, B: 1 });
assert.deepEqual(metrics.observability.abTesting.pendingTestIds, ["ab-20260530-devio-ops"]);
assert.equal(metrics.observability.latestSyncedPosts[0].tweetId, "post-zero-sync");
assert.equal(metrics.observability.latestSyncedPosts[0].engagementScore, 0);
assert.equal(metrics.observability.latestSyncedPosts[1].tweetId, "post-fresh");
assert.equal(metrics.observability.latestSyncedPosts[1].engagementScore, 227);
assert.equal(metrics.observability.latestSyncedPosts[1].abTest?.resultRecorded, true);

assert.match(dashboardSource, /Social Learning Observability/);
assert.match(dashboardSource, /Metrics sync status/);
assert.match(dashboardSource, /Closed-loop feedback/);
assert.match(dashboardSource, /Turns synced receipts into prompt guidance without live write/);
assert.match(dashboardSource, /Weekly recommendations/);
assert.match(dashboardSource, /A\/B result ledger/);
assert.match(dashboardSource, /metricsSyncedAt/);
assert.match(dashboardSource, /pendingTestIds/);

for (const forbidden of [
  "APPROVE EXECUTION",
  "PRIVATE_KEY",
  "API_KEY=",
  "secret=",
]) {
  assert.equal(JSON.stringify(metrics.observability).includes(forbidden), false);
}

console.log("admin social observability contract passed");
