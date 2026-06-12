/**
 * Social Engine — Global Alpha Ingestion Tests
 *
 * Verifies the read-only scout layer behind global_alpha_watch.
 * Candidate fetching is dependency-injected; no live X writes or public post APIs.
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-global-alpha-ingestion.ts
 */

import assert from "node:assert/strict";
import type { ReplyQueueFile } from "../../../app/api/admin/social/queue-model.js";
import type { WatchlistConfig } from "../scripts/watchlist.js";
import {
  buildGlobalAlphaReviewQueueItems,
  scoutGlobalAlphaCandidates,
  upsertGlobalAlphaReviewQueueItems,
  type GlobalAlphaCandidateFetcher,
} from "../scripts/global-alpha-ingestion.js";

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
  updatedAt: "2026-06-12T00:00:00.000Z",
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
      handles: ["1CrypticPoet", "MrsYuckyDuck"],
      topics: ["Base culture", "community", "builder energy"],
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
    avoid: ["financial advice", "token shills", "private admin details"],
  },
};

async function main(): Promise<void> {
  console.log("\n🧪  Global alpha ingestion tests\n");

  await test("scouts watchlist handles through an injected read-only fetcher", async () => {
    const requestedHandles: string[] = [];
    const fetcher: GlobalAlphaCandidateFetcher = async (handle, input) => {
      requestedHandles.push(`${handle}:${input.maxTweetsPerHandle}`);
      if (handle === "base") {
        return [
          {
            tweet: {
              id: "base-1",
              text: "Base App agents are shipping x402 payment rails overnight",
              authorUsername: "base",
              createdAt: "2026-06-12T06:00:00.000Z",
            },
            metrics: { likes: 42, reposts: 9, replies: 4 },
          },
        ];
      }
      if (handle === "1CrypticPoet") {
        return [
          {
            tweet: {
              id: "poet-1",
              text: "based things are happening; Base szn is underway",
              authorUsername: "1CrypticPoet",
              createdAt: "2026-06-12T06:05:00.000Z",
            },
            metrics: { likes: 30, reposts: 7, replies: 5 },
          },
        ];
      }
      return [];
    };

    const candidates = await scoutGlobalAlphaCandidates(watchlist, fetcher, {
      maxTweetsPerHandle: 3,
    });

    assert.deepEqual(requestedHandles, [
      "base:3",
      "jessepollak:3",
      "1CrypticPoet:3",
      "MrsYuckyDuck:3",
      "OxTrenchor:3",
    ]);
    assert.deepEqual(candidates.map((candidate) => candidate.tweet.id), [
      "base-1",
      "poet-1",
    ]);
  });

  await test("builds pending review queue items for actionable recommendations only", () => {
    const items = buildGlobalAlphaReviewQueueItems(
      [
        {
          tweet: {
            id: "quote-1",
            text: "Base x402 agent payments are turning APIs into revenue rails",
            authorUsername: "base",
          },
          metrics: { likes: 100, reposts: 20, replies: 10 },
        },
        {
          tweet: {
            id: "repost-1",
            text: "based things are happening on Base",
            authorUsername: "1CrypticPoet",
          },
          metrics: { likes: 30, reposts: 5, replies: 2 },
        },
        {
          tweet: {
            id: "skip-1",
            text: "random Base thing from a non-watchlist account",
            authorUsername: "random_builder",
          },
          metrics: { likes: 9000, reposts: 9000, replies: 9000 },
        },
      ],
      { watchlist, now: "2026-06-12T06:30:00.000Z" },
    );

    assert.equal(items.length, 2);
    assert.equal(items[0].id, "global-alpha-quote-1-quote");
    assert.equal(items[0].source, "global-alpha-ingestion");
    assert.equal(items[0].status, "pending");
    assert.equal(items[0].mentionId, "quote-1");
    assert.equal(items[0].mentionAuthor, "base");
    assert.equal(items[0].reviewReason, "explainable_base_alpha");
    assert.deepEqual(items[0].riskFlags, [
      "global_alpha_watch",
      "recommended_quote",
      "explainable_base_alpha",
    ]);
    assert.match(items[0].proposedReply, /Draft a D0xedDev quote/i);
    assert.match(items[0].context ?? "", /read-only recommendation/i);
    assert.equal(items[1].id, "global-alpha-repost-1-repost");
    assert.match(items[1].proposedReply, /Review trusted signal before reposting/i);
    assert.equal(items[1].createdAt, "2026-06-12T06:30:00.000Z");
  });

  await test("routes media recommendations to review with media metadata preserved", () => {
    const items = buildGlobalAlphaReviewQueueItems(
      [
        {
          tweet: {
            id: "media-1",
            text: "Base alpha in this video",
            authorUsername: "1CrypticPoet",
            media: [
              {
                mediaKey: "m1",
                type: "video",
                previewImageUrl: "https://example.com/preview.jpg",
                durationMs: 4200,
              },
            ],
          },
          metrics: { likes: 10, reposts: 2, replies: 1 },
        },
      ],
      { watchlist, now: "2026-06-12T06:35:00.000Z" },
    );

    assert.equal(items.length, 1);
    assert.equal(items[0].id, "global-alpha-media-1-review");
    assert.equal(items[0].styleTag, "global-alpha-review");
    assert.equal(items[0].reviewReason, "media_requires_visual_analysis");
    assert.deepEqual(items[0].media, [
      {
        kind: "video",
        source: "global-alpha-watch",
        tweetId: "media-1",
        previewImageUrl: "https://example.com/preview.jpg",
        durationMs: 4200,
      },
    ]);
  });

  await test("upserts global alpha items without duplicating existing queue entries", () => {
    const queue: ReplyQueueFile = {
      items: [
        {
          id: "global-alpha-quote-1-quote",
          mentionId: "quote-1",
          mentionAuthor: "base",
          mentionText: "old text",
          proposedReply: "old draft",
          riskFlags: ["old"],
          styleTag: "old",
          confidence: 0,
          status: "pending",
          createdAt: "2026-06-12T06:00:00.000Z",
          updatedAt: "2026-06-12T06:00:00.000Z",
          source: "global-alpha-ingestion",
          reviewReason: "old",
        },
      ],
      receipts: [],
    };
    const [replacement, fresh] = buildGlobalAlphaReviewQueueItems(
      [
        {
          tweet: {
            id: "quote-1",
            text: "Base x402 agent payments are the new API revenue rail",
            authorUsername: "base",
          },
          metrics: { likes: 55, reposts: 12, replies: 4 },
        },
        {
          tweet: {
            id: "repost-2",
            text: "Base builders keep shipping",
            authorUsername: "1CrypticPoet",
          },
          metrics: { likes: 12, reposts: 3, replies: 1 },
        },
      ],
      { watchlist, now: "2026-06-12T06:45:00.000Z" },
    );

    const updated = upsertGlobalAlphaReviewQueueItems(queue, [replacement, fresh]);

    assert.equal(updated.items.length, 2);
    assert.equal(updated.items[0].id, "global-alpha-repost-2-repost");
    assert.equal(updated.items[1].id, "global-alpha-quote-1-quote");
    assert.equal(updated.items[1].mentionText, "Base x402 agent payments are the new API revenue rail");
    assert.equal(updated.items[1].createdAt, "2026-06-12T06:00:00.000Z");
    assert.equal(updated.items[1].status, "pending");
    assert.deepEqual(updated.receipts, []);
  });

  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
