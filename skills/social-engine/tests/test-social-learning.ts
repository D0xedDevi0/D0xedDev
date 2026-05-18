/**
 * Social Engine — Social Learning Tests
 *
 * Verifies the performance scoring + learning loop heuristics.
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-social-learning.ts
 */

import assert from "node:assert/strict";
import type { ContentStyle } from "../scripts/content-generator.js";
import {
  buildLearningInsights,
  buildLearningReport,
  buildPerformanceEntriesFromPostedTweets,
  scorePerformanceEntry,
  summarizeTopStyles,
  type PerformanceMemory,
  type PerformanceMemoryEntry,
  type PostedTweetLogEntry,
} from "../scripts/social-learning.js";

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

function makeEntry(
  id: string,
  topic: string,
  style: ContentStyle,
  metrics: Partial<PerformanceMemoryEntry["metrics"]>,
  createdAt: string,
): PerformanceMemoryEntry {
  return {
    id,
    topic,
    style,
    createdAt,
    metrics: {
      impressions: metrics.impressions ?? 0,
      likes: metrics.likes ?? 0,
      shares: metrics.shares ?? 0,
      replies: metrics.replies ?? 0,
    },
  };
}

async function main(): Promise<void> {
  console.log("\n🧪  Social learning tests\n");

  await test("performance score weights replies/shares above likes", () => {
    const likesOnly = makeEntry(
      "likes-only",
      "Base growth",
      "community",
      { likes: 22, shares: 0, replies: 0 },
      "2026-05-10T12:00:00.000Z",
    );
    const conversationHeavy = makeEntry(
      "conversation-heavy",
      "Base growth",
      "community",
      { likes: 10, shares: 4, replies: 3 },
      "2026-05-10T12:05:00.000Z",
    );

    assert.ok(
      scorePerformanceEntry(conversationHeavy) >
        scorePerformanceEntry(likesOnly),
      "Replies + shares should outrank a likes-only post",
    );
  });

  await test("recent repeated topics are flagged as avoid/reduce", () => {
    const memory: PerformanceMemory = {
      updatedAt: "2026-05-10T12:10:00.000Z",
      entries: [
        makeEntry(
          "1",
          "Base AI agents",
          "alpha",
          { likes: 12, shares: 5, replies: 4 },
          "2026-05-10T12:00:00.000Z",
        ),
        makeEntry(
          "2",
          "GM builders",
          "community",
          { likes: 9, shares: 2, replies: 2 },
          "2026-05-10T11:00:00.000Z",
        ),
        makeEntry(
          "3",
          "Base AI agents",
          "alpha",
          { likes: 10, shares: 4, replies: 3 },
          "2026-05-10T10:00:00.000Z",
        ),
        makeEntry(
          "4",
          "GM builders",
          "community",
          { likes: 7, shares: 1, replies: 2 },
          "2026-05-10T09:00:00.000Z",
        ),
        makeEntry(
          "5",
          "Base AI agents",
          "alpha",
          { likes: 11, shares: 3, replies: 4 },
          "2026-05-10T08:00:00.000Z",
        ),
        makeEntry(
          "6",
          "x402 usage",
          "alpha",
          { likes: 14, shares: 4, replies: 3 },
          "2026-05-10T07:00:00.000Z",
        ),
      ],
    };

    const insights = buildLearningInsights(memory, {
      mlAvailability: {
        available: false,
        status: "unknown",
        modelVersion: "n/a",
        accuracy: 0,
        trainedAt: null,
      },
    });

    const fatigue = Object.fromEntries(
      insights.topicFatigue.map((entry) => [entry.topic, entry.action]),
    );

    assert.equal(fatigue["Base AI agents"], "avoid");
    assert.equal(fatigue["GM builders"], "reduce");
  });

  await test("style summaries produce top-style ordering", () => {
    const entries: PerformanceMemoryEntry[] = [
      makeEntry(
        "a1",
        "Base AI agents",
        "alpha",
        { likes: 15, shares: 6, replies: 4 },
        "2026-05-10T12:00:00.000Z",
      ),
      makeEntry(
        "a2",
        "x402 adoption",
        "alpha",
        { likes: 12, shares: 4, replies: 3 },
        "2026-05-10T11:00:00.000Z",
      ),
      makeEntry(
        "c1",
        "GM builders",
        "community",
        { likes: 14, shares: 2, replies: 1 },
        "2026-05-10T10:00:00.000Z",
      ),
      makeEntry(
        "c2",
        "Builder check-in",
        "community",
        { likes: 11, shares: 1, replies: 2 },
        "2026-05-10T09:00:00.000Z",
      ),
      makeEntry(
        "s1",
        "Weekend memes",
        "shitpost",
        { likes: 8, shares: 1, replies: 0 },
        "2026-05-10T08:00:00.000Z",
      ),
    ];

    const styles = summarizeTopStyles(entries, 3);
    assert.deepEqual(
      styles.map((entry) => entry.style),
      ["alpha", "community", "shitpost"],
    );
  });

  await test("posted tweet log entries require real non-zero metrics before seeding performance memory", () => {
    const postedTweets: PostedTweetLogEntry[] = [
      {
        id: "dry-run-tweet",
        topic: "Gm builders",
        style: "community",
        postedAt: "2026-05-10T11:00:00.000Z",
        source: "scheduler",
        text: "gm builders",
        dryRun: true,
        metrics: { likes: 99 },
      },
      {
        id: "zero-metric-live-tweet",
        topic: "Base AI agents",
        style: "alpha",
        postedAt: "2026-05-10T12:00:00.000Z",
        source: "scheduler",
        text: "alpha thread",
        dryRun: false,
      },
      {
        id: "zero-engagement-shape",
        topic: "Legacy engagement log",
        style: "community",
        postedAt: "2026-05-10T12:30:00.000Z",
        source: "engagement-log",
        text: "legacy fallback should not seed zeros",
        dryRun: false,
        metrics: { impressions: 0, likes: 0, shares: 0, replies: 0 },
      },
      {
        id: "live-metric-tweet",
        topic: "x402 usage",
        style: "alpha",
        postedAt: "2026-05-10T13:00:00.000Z",
        source: "scheduler",
        text: "x402 alpha",
        dryRun: false,
        metrics: { impressions: 120, likes: 7, shares: 2, replies: 1 },
      },
    ];

    const entries = buildPerformanceEntriesFromPostedTweets(postedTweets);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].id, "live-metric-tweet");
    assert.equal(entries[0].metrics.likes, 7);
    assert.equal(entries[0].style, "alpha");
  });

  await test("learning report emits safe weekly recommendations and admin lessons", () => {
    const memory: PerformanceMemory = {
      updatedAt: "2026-05-15T12:30:00.000Z",
      lastRefreshStatus: "fallback",
      entries: [
        makeEntry(
          "r1",
          "Base AI agents",
          "alpha",
          { likes: 20, shares: 6, replies: 5 },
          "2026-05-15T12:00:00.000Z",
        ),
        makeEntry(
          "r2",
          "Base AI agents",
          "alpha",
          { likes: 18, shares: 4, replies: 4 },
          "2026-05-15T11:00:00.000Z",
        ),
        makeEntry(
          "r3",
          "Base AI agents",
          "alpha",
          { likes: 17, shares: 4, replies: 3 },
          "2026-05-15T10:00:00.000Z",
        ),
        makeEntry(
          "r4",
          "x402 usage",
          "community",
          { likes: 11, shares: 3, replies: 2 },
          "2026-05-15T09:00:00.000Z",
        ),
      ],
    };

    const insights = buildLearningInsights(memory, {
      mlAvailability: {
        available: true,
        status: "trained",
        modelVersion: "v-social-1",
        accuracy: 0.82,
        trainedAt: "2026-05-15T02:00:00.000Z",
      },
    });
    const report = buildLearningReport(memory, insights);

    assert.equal(report.updatedAt, memory.updatedAt);
    assert.equal(report.status, "fallback");
    assert.ok(
      report.weeklyRecommendations.some((item) => item.includes("Lean into")),
    );
    assert.ok(
      report.weeklyRecommendations.some((item) => item.includes("avoid")),
    );
    assert.ok(report.promptContext.includes("Recent winning styles"));
    assert.equal(report.adminOnly.topLessons.length >= 3, true);
  });

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Test runner failed:", err);
  process.exit(1);
});
