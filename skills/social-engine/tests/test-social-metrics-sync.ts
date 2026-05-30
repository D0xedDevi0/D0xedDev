/**
 * Social Engine — Metrics Sync Tests
 *
 * Verifies that real read-only tweet metrics are copied back into posted-tweets,
 * only non-zero live metrics feed performance memory, and A/B result writes are
 * emitted once per variant receipt.
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-social-metrics-sync.ts
 */

import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildPostedTweetMetricsSync,
  syncPostedTweetMetrics,
  type PostedTweetMetricsSyncEntry,
  type TweetMetricSnapshot,
} from "../scripts/social-metrics-sync.js";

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

function makePost(
  overrides: Partial<PostedTweetMetricsSyncEntry>,
): PostedTweetMetricsSyncEntry {
  return {
    id: "tweet-1",
    text: "Base builders keep receipts.",
    topic: "Base builders",
    style: "community",
    source: "scheduler",
    postedAt: "2026-05-30T10:00:00.000Z",
    dryRun: false,
    ...overrides,
  };
}

async function main(): Promise<void> {
  console.log("\n🧪  Social metrics sync tests\n");

  await test("sync updates posted-tweets metrics but feeds only non-zero live metrics into memory", () => {
    const now = "2026-05-30T19:20:00.000Z";
    const posts: PostedTweetMetricsSyncEntry[] = [
      makePost({
        id: "local-1",
        platformPostIds: { twitter: "tw-1" },
        abTest: { testId: "test-1", variantId: "variant-1", variant: "A" },
      }),
      makePost({
        id: "tw-zero",
        topic: "Zero metric post",
        style: "alpha",
        abTest: { testId: "test-zero", variantId: "variant-zero", variant: "B" },
      }),
      makePost({
        id: "dry-1",
        dryRun: true,
        platformPostIds: { twitter: "tw-dry" },
        metrics: { likes: 99 },
      }),
      makePost({
        id: "tw-recorded",
        topic: "Already recorded",
        style: "shitpost",
        abTest: {
          testId: "test-recorded",
          variantId: "variant-recorded",
          variant: "B",
          resultRecordedAt: "2026-05-30T18:00:00.000Z",
        },
      }),
    ];
    const metrics: TweetMetricSnapshot[] = [
      { tweetId: "tw-1", impressions: 120, likes: 7, shares: 2, replies: 1 },
      { tweetId: "tw-zero", impressions: 0, likes: 0, shares: 0, replies: 0 },
      { tweetId: "tw-dry", impressions: 400, likes: 40, shares: 4, replies: 2 },
      { tweetId: "tw-recorded", impressions: 80, likes: 3, shares: 1, replies: 2 },
    ];

    const result = buildPostedTweetMetricsSync(posts, metrics, { now });

    assert.equal(result.matchedMetricCount, 3);
    assert.equal(result.updatedPostCount, 3);

    const updatedOne = result.postedTweets.find((entry) => entry.id === "local-1");
    assert.deepEqual(updatedOne?.metrics, {
      impressions: 120,
      likes: 7,
      shares: 2,
      replies: 1,
    });
    assert.equal(updatedOne?.metricsSyncedAt, now);
    assert.equal(updatedOne?.abTest?.resultRecordedAt, now);

    const zero = result.postedTweets.find((entry) => entry.id === "tw-zero");
    assert.deepEqual(zero?.metrics, {
      impressions: 0,
      likes: 0,
      shares: 0,
      replies: 0,
    });
    assert.equal(zero?.abTest?.resultRecordedAt, undefined);

    const dryRun = result.postedTweets.find((entry) => entry.id === "dry-1");
    assert.deepEqual(dryRun?.metrics, { likes: 99 });
    assert.equal(dryRun?.metricsSyncedAt, undefined);

    assert.deepEqual(
      result.performanceEntries.map((entry) => entry.id),
      ["local-1", "tw-recorded"],
    );
    assert.deepEqual(result.abVariantResults, [
      {
        testId: "test-1",
        variantId: "variant-1",
        variant: "A",
        engagement: { likes: 7, shares: 2, comments: 1 },
      },
    ]);

    assert.equal(posts[0].metrics, undefined, "pure sync must not mutate inputs");
  });

  await test("sync does not duplicate A/B result records already marked on posted tweet", () => {
    const result = buildPostedTweetMetricsSync(
      [
        makePost({
          id: "tw-2",
          abTest: {
            testId: "test-2",
            variantId: "variant-2",
            variant: "B",
            resultRecordedAt: "2026-05-30T18:00:00.000Z",
          },
        }),
      ],
      [{ tweetId: "tw-2", impressions: 42, likes: 1, shares: 1, replies: 1 }],
      { now: "2026-05-30T19:30:00.000Z" },
    );

    assert.equal(result.performanceEntries.length, 1);
    assert.equal(result.abVariantResults.length, 0);
    assert.equal(
      result.postedTweets[0].abTest?.resultRecordedAt,
      "2026-05-30T18:00:00.000Z",
    );
  });

  await test("live sync performance entries exclude stale persisted metrics absent from current fetch", () => {
    const result = buildPostedTweetMetricsSync(
      [
        makePost({
          id: "stale-nonzero",
          topic: "Old signal",
          style: "alpha",
          metrics: { impressions: 500, likes: 40, shares: 3, replies: 2 },
          metricsSyncedAt: "2026-05-29T12:00:00.000Z",
          abTest: {
            testId: "test-stale",
            variantId: "variant-stale",
            variant: "A",
          },
        }),
        makePost({
          id: "fresh-match",
          topic: "Fresh signal",
          style: "community",
        }),
      ],
      [{ tweetId: "fresh-match", impressions: 12, likes: 2, shares: 1, replies: 0 }],
      { now: "2026-05-30T19:45:00.000Z" },
    );

    assert.deepEqual(
      result.performanceEntries.map((entry) => entry.id),
      ["fresh-match"],
    );
    assert.equal(result.abVariantResults.length, 0);
    assert.equal(
      result.postedTweets.find((entry) => entry.id === "stale-nonzero")?.abTest
        ?.resultRecordedAt,
      undefined,
    );
  });

  await test("syncPostedTweetMetrics persists metrics and records A/B results through injected callbacks", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "social-metrics-sync-"));
    const postedTweetsPath = join(tempDir, "posted-tweets.json");
    const recorded: Array<{
      testId: string;
      variantId: string;
      variant: "A" | "B";
      engagement: { likes: number; shares: number; comments: number };
    }> = [];

    try {
      await writeFile(
        postedTweetsPath,
        JSON.stringify(
          [
            makePost({
              id: "local-io",
              platformPostIds: { twitter: "tw-io" },
              abTest: { testId: "test-io", variantId: "variant-io", variant: "A" },
            }),
          ],
          null,
          2,
        ),
      );

      const result = await syncPostedTweetMetrics({
        postedTweetsPath,
        now: "2026-05-30T20:00:00.000Z",
        fetchLiveMetrics: async () => [
          { tweetId: "tw-io", impressions: 99, likes: 5, shares: 2, replies: 3 },
        ],
        recordVariantResult: (testId, variantId, variant, engagement) => {
          recorded.push({ testId, variantId, variant, engagement });
        },
      });

      const persisted = JSON.parse(
        await readFile(postedTweetsPath, "utf-8"),
      ) as PostedTweetMetricsSyncEntry[];

      assert.equal(result.performanceEntries.length, 1);
      assert.equal(persisted[0].metrics?.likes, 5);
      assert.equal(persisted[0].abTest?.resultRecordedAt, "2026-05-30T20:00:00.000Z");
      assert.deepEqual(recorded, [
        {
          testId: "test-io",
          variantId: "variant-io",
          variant: "A",
          engagement: { likes: 5, shares: 2, comments: 3 },
        },
      ]);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Test runner failed:", err);
  process.exit(1);
});
