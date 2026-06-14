/**
 * Social Engine — Global Alpha Scout Runner Tests
 *
 * Verifies the operator-facing read-only scout runner that fetches watchlist
 * tweets, transforms actionable recommendations into review queue items, and
 * persists only to the shared review queue model. No public X write APIs are
 * allowed in this runner.
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-global-alpha-scout-runner.ts
 */

import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { ReplyQueueFile } from "../../../app/api/admin/social/queue-model.js";
import type { WatchlistConfig } from "../scripts/watchlist.js";
import {
  runGlobalAlphaScout,
  type GlobalAlphaScoutRuntime,
} from "../scripts/global-alpha-scout-runner.js";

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

const watchlist: WatchlistConfig = {
  version: 1,
  updatedAt: "2026-06-13T00:00:00.000Z",
  description: "test watchlist",
  lanes: {
    core_base: {
      label: "Base Core",
      priority: "high",
      handles: ["base", "jessepollak"],
      topics: ["Base ecosystem", "onchain agents", "x402"],
    },
    based_chads: {
      label: "Based Chads & Friends",
      priority: "medium",
      handles: ["1CrypticPoet"],
      topics: ["Base culture", "community"],
    },
    nuked: {
      label: "NUKED",
      priority: "critical",
      handles: ["OxTrenchor"],
      topics: ["scam patterns"],
    },
  },
  engagementPolicy: {
    maxOriginalPostsPerRun: 1,
    maxEngagementWritesPerRun: 2,
    preferOriginalSynthesisWhenApiBlocksReplies: true,
    avoid: ["financial advice", "private admin details"],
  },
};

function createRuntime(queuePath: string): {
  runtime: GlobalAlphaScoutRuntime;
  writes: ReplyQueueFile[];
  requested: string[];
} {
  const writes: ReplyQueueFile[] = [];
  const requested: string[] = [];
  const runtime: GlobalAlphaScoutRuntime = {
    loadWatchlistConfig: async () => watchlist,
    readReplyQueue: async () => ({
      items: [
        {
          id: "global-alpha-existing-quote",
          mentionId: "existing",
          mentionAuthor: "base",
          mentionText: "old",
          proposedReply: "old",
          riskFlags: ["old"],
          styleTag: "old",
          confidence: 0,
          status: "pending",
          createdAt: "2026-06-13T05:00:00.000Z",
          updatedAt: "2026-06-13T05:00:00.000Z",
        },
      ],
      receipts: [],
    }),
    writeReplyQueue: async (path, queue) => {
      assert.equal(path, queuePath);
      writes.push(queue);
    },
    summarizeReplyQueue: (queue) => ({
      total: queue.items.length,
      pending: queue.items.filter((item) => item.status === "pending").length,
      approved: queue.items.filter((item) => item.status === "approved").length,
      rejected: queue.items.filter((item) => item.status === "rejected").length,
      unsafe: queue.items.filter((item) => item.status === "unsafe").length,
      regenerated: queue.items.filter((item) => item.status === "regenerated").length,
      posted: queue.items.filter((item) => item.status === "posted").length,
      receipts: queue.receipts.length,
    }),
    resolveReplyQueuePath: () => queuePath,
    fetchCandidatesForHandle: async (handle, input) => {
      requested.push(`${handle}:${input.maxTweetsPerHandle}`);
      if (handle === "base") {
        return [
          {
            tweet: {
              id: "base-alpha-1",
              text: "Base x402 agent payments are turning APIs into revenue rails",
              authorUsername: "base",
              createdAt: "2026-06-13T10:00:00.000Z",
            },
            metrics: { likes: 88, reposts: 14, replies: 9 },
          },
        ];
      }
      if (handle === "1CrypticPoet") {
        return [
          {
            tweet: {
              id: "poet-alpha-1",
              text: "Base builders keep shipping receipts",
              authorUsername: "1CrypticPoet",
              createdAt: "2026-06-13T10:01:00.000Z",
            },
            metrics: { likes: 44, reposts: 8, replies: 5 },
          },
        ];
      }
      if (handle === "OxTrenchor") {
        return [
          {
            tweet: {
              id: "blocked-alpha-1",
              text: "financial advice token shill",
              authorUsername: "OxTrenchor",
            },
            metrics: { likes: 999, reposts: 999, replies: 999 },
          },
        ];
      }
      return [];
    },
  };
  return { runtime, writes, requested };
}

async function main(): Promise<void> {
  console.log("\n🧪  Global alpha scout runner tests\n");

  await test("fetches watchlist candidates and persists actionable queue items", async () => {
    const queuePath = "/tmp/d0xeddev-reply-queue.json";
    const { runtime, writes, requested } = createRuntime(queuePath);

    const result = await runGlobalAlphaScout({
      runtime,
      queuePath,
      maxTweetsPerHandle: 2,
      maxItems: 3,
      now: "2026-06-13T10:05:00.000Z",
    });

    assert.deepEqual(requested, [
      "base:2",
      "jessepollak:2",
      "1CrypticPoet:2",
      "OxTrenchor:2",
    ]);
    assert.equal(result.fetchedCandidates, 3);
    assert.equal(result.actionableItems, 2);
    assert.equal(result.queueBefore.pending, 1);
    assert.equal(result.queueAfter.pending, 3);
    assert.equal(result.dryRun, false);
    assert.equal(writes.length, 1);
    assert.deepEqual(
      writes[0].items.slice(0, 2).map((item) => item.id),
      ["global-alpha-base-alpha-1-quote", "global-alpha-poet-alpha-1-repost"],
    );
    assert.match(result.summary, /GLOBAL ALPHA SCOUT RUNNER/i);
    assert.match(result.summary, /mode: read-only/i);
    assert.match(result.summary, /queue write: persisted/i);
    assert.match(result.summary, /public writes: none/i);
  });

  await test("supports dry-run summaries without writing the review queue", async () => {
    const queuePath = "/tmp/d0xeddev-reply-queue-dry.json";
    const { runtime, writes } = createRuntime(queuePath);

    const result = await runGlobalAlphaScout({
      runtime,
      queuePath,
      maxTweetsPerHandle: 1,
      maxItems: 1,
      dryRun: true,
      now: "2026-06-13T10:10:00.000Z",
    });

    assert.equal(result.actionableItems, 1);
    assert.equal(result.queueBefore.pending, 1);
    assert.equal(result.queueAfter.pending, 2);
    assert.equal(result.dryRun, true);
    assert.equal(writes.length, 0);
    assert.match(result.summary, /queue write: dry-run/i);
  });

  await test("runner source does not import public write APIs", async () => {
    const source = await readFile(
      "skills/social-engine/scripts/global-alpha-scout-runner.ts",
      "utf-8",
    );
    assert.doesNotMatch(source, /postTweet|replyToTweet|retweet|likeTweet/);
    assert.doesNotMatch(source, /assertLiveWriteApprovedUnlessDryRun/);
  });

  await test("runner writes through the existing queue model", async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), "d0x-alpha-scout-"));
    try {
      const queuePath = join(tempRoot, "reply-queue.json");
      const { runtime } = createRuntime(queuePath);
      const result = await runGlobalAlphaScout({
        runtime,
        queuePath,
        maxTweetsPerHandle: 1,
        maxItems: 2,
        now: "2026-06-13T10:15:00.000Z",
      });
      assert.equal(result.queueAfter.pending, 3);
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });

  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
