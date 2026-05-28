import { strict as assert } from "node:assert";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  buildAdminSocialMetricsData,
  type AdminSocialMetricsSource,
} from "../app/api/admin/social/metrics/metrics-model";

const now = new Date("2026-05-27T16:00:00.000Z");
const tmp = mkdtempSync(join(tmpdir(), "d0xeddev-live-window-recap-"));
const receiptsPath = join(tmp, "live-window-receipts.json");
const dashboardSource = readFileSync("app/admin/social/page.tsx", "utf-8");

try {
  writeFileSync(
    receiptsPath,
    JSON.stringify(
      {
        receipts: [
          {
            kind: "social_live_window_receipt",
            event: "bounded_runtime_reached",
            generatedAt: "2026-05-27T15:30:00.000Z",
            source: "social-engine API_KEY=must-not-leak",
            mode: "live",
            window: {
              startedAt: "2026-05-27T03:30:00.000Z",
              maxRuntimeMinutes: 720,
              selfStopConfigured: true,
            },
            sideEffects: {
              livePostingEnabled: true,
              safeOnlyReplies: true,
              backlogRepliesEnabled: false,
              visualEngineEnabled: false,
            },
            counts: {
              livePosts: 12,
              blocked: 4,
              replies: 0,
            },
            note: "APPROVE EXECUTION should never leak",
          },
          {
            kind: "social_live_window_receipt",
            event: "started",
            generatedAt: "2026-05-27T03:30:00.000Z",
            source: "social-engine token=supersecret",
            mode: "live",
            window: {
              startedAt: "2026-05-27T03:30:00.000Z",
              maxRuntimeMinutes: 720,
              selfStopConfigured: true,
            },
            sideEffects: {
              livePostingEnabled: true,
              safeOnlyReplies: true,
              backlogRepliesEnabled: false,
              visualEngineEnabled: false,
            },
          },
        ],
      },
      null,
      2,
    ),
  );

  const source: AdminSocialMetricsSource = {
    posts: [
      {
        tweetId: "2059625148555374725",
        text: "Good morning builders ☕ Base DeFi TVL +9% WoW.",
        style: "alpha",
        platform: "twitter",
        dryRun: false,
        postedAt: "2026-05-27T15:00:00.000Z",
      },
      {
        tweetId: "dry-run-1",
        text: "dry run",
        dryRun: true,
        postedAt: "2026-05-27T15:10:00.000Z",
      },
    ],
    engagementLog: [
      {
        tweetId: "skipped-1",
        type: "skipped",
        timestamp: "2026-05-27T14:30:00.000Z",
        reason: "external_link_without_manual_safe_reply",
      },
    ],
    performanceMemory: {},
    watchlist: {},
    killSwitch: { killed: false },
    circuitBreaker: { tripped: false },
    liveWindowReceiptsPath: receiptsPath,
    env: {
      SOCIAL_DRY_RUN: "false",
      SOCIAL_AUTO_REPLY_TIER: "safe_only",
      SOCIAL_REPLY_TO_EXISTING_BACKLOG: "false",
      SOCIAL_MAX_RUNTIME_MINUTES: "720",
    },
    now,
  };

  const metrics = buildAdminSocialMetricsData(source);

  assert.equal(metrics.liveWindow.receipts.total, 2);
  assert.equal(metrics.liveWindow.receipts.started, 1);
  assert.equal(metrics.liveWindow.receipts.selfStopped, 1);
  assert.equal(metrics.liveWindow.receipts.latest?.event, "bounded_runtime_reached");
  assert.equal(metrics.liveWindow.recap.mode, "live");
  assert.equal(metrics.liveWindow.recap.livePosts24h, 1);
  assert.equal(metrics.liveWindow.recap.blocked24h, 1);
  assert.equal(metrics.liveWindow.recap.safeOnlyReplies, true);
  assert.equal(metrics.liveWindow.recap.backlogRepliesEnabled, false);
  assert.equal(metrics.liveWindow.recap.selfStopConfigured, true);
  assert.equal(metrics.liveWindow.recap.maxRuntimeMinutes, 720);
  assert.equal(metrics.liveWindow.recap.latestLivePost?.tweetId, "2059625148555374725");
  assert.equal(metrics.liveWindow.card.state, "self-stopped");
  assert.equal(metrics.liveWindow.card.statusLabel, "Self-stopped cleanly");
  assert.equal(metrics.liveWindow.card.tone, "safe");
  assert.equal(metrics.liveWindow.card.startedAt, "2026-05-27T03:30:00.000Z");
  assert.equal(metrics.liveWindow.card.endsAt, "2026-05-27T15:30:00.000Z");
  assert.equal(metrics.liveWindow.card.elapsedMinutes, 720);
  assert.equal(metrics.liveWindow.card.remainingMinutes, 0);
  assert.equal(metrics.liveWindow.card.progressPercent, 100);
  assert.equal(metrics.liveWindow.card.livePosts24h, 1);
  assert.equal(metrics.liveWindow.card.blocked24h, 1);

  writeFileSync(
    receiptsPath,
    JSON.stringify(
      {
        receipts: [
          {
            kind: "social_live_window_receipt",
            event: "started",
            generatedAt: "2026-05-27T03:30:00.000Z",
            source: "social-engine",
            mode: "live",
            window: {
              startedAt: "2026-05-27T03:30:00.000Z",
              maxRuntimeMinutes: 720,
              selfStopConfigured: true,
            },
            sideEffects: {
              livePostingEnabled: true,
              safeOnlyReplies: true,
              backlogRepliesEnabled: false,
              visualEngineEnabled: false,
            },
          },
        ],
      },
      null,
      2,
    ),
  );

  const activeMetrics = buildAdminSocialMetricsData({
    ...source,
    now: new Date("2026-05-27T04:00:00.000Z"),
  });
  assert.equal(activeMetrics.liveWindow.card.state, "active");
  assert.equal(activeMetrics.liveWindow.card.statusLabel, "Live window active");
  assert.equal(activeMetrics.liveWindow.card.tone, "live");
  assert.equal(activeMetrics.liveWindow.card.elapsedMinutes, 30);
  assert.equal(activeMetrics.liveWindow.card.remainingMinutes, 690);
  assert.equal(activeMetrics.liveWindow.card.progressPercent, 4);

  const envConfiguredMetrics = buildAdminSocialMetricsData({
    ...source,
    liveWindowReceiptsPath: join(tmp, "missing-live-window-receipts.json"),
    env: {
      ...source.env,
      SOCIAL_MAX_RUNTIME_MS: undefined,
      SOCIAL_MAX_RUNTIME_SECONDS: "45",
      SOCIAL_MAX_RUNTIME_MINUTES: "0",
    },
  });
  assert.equal(envConfiguredMetrics.liveWindow.recap.selfStopConfigured, true);
  assert.equal(envConfiguredMetrics.liveWindow.recap.maxRuntimeMinutes, 1);
  assert.equal(envConfiguredMetrics.liveWindow.card.selfStopConfigured, true);
  assert.equal(envConfiguredMetrics.liveWindow.card.endsAt, null);
  assert.equal(envConfiguredMetrics.liveWindow.card.remainingMinutes, null);

  const envDisabledMetrics = buildAdminSocialMetricsData({
    ...source,
    liveWindowReceiptsPath: join(tmp, "missing-live-window-receipts.json"),
    env: {
      ...source.env,
      SOCIAL_MAX_RUNTIME_MS: undefined,
      SOCIAL_MAX_RUNTIME_SECONDS: undefined,
      SOCIAL_MAX_RUNTIME_MINUTES: "0",
    },
  });
  assert.equal(envDisabledMetrics.liveWindow.recap.selfStopConfigured, false);
  assert.equal(envDisabledMetrics.liveWindow.recap.maxRuntimeMinutes, null);
  assert.equal(envDisabledMetrics.liveWindow.card.selfStopConfigured, false);

  const serialized = JSON.stringify(metrics.liveWindow);
  assert.match(dashboardSource, /Live Window Dashboard Card v1/);
  assert.match(dashboardSource, /Window progress/);
  assert.match(dashboardSource, /Bounded live command/);
  assert.match(dashboardSource, /Live Window Recap/);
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
      `live-window metrics leaked ${forbidden}`,
    );
  }

  assert.match(dashboardSource, /Live Window Recap/);
  assert.match(dashboardSource, /Self-stop/);
  assert.match(dashboardSource, /safe-only replies/i);

  console.log("admin social live-window recap checks passed");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
