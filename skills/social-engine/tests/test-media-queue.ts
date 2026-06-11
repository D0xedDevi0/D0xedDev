/**
 * Media Inspection Queue Tests
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-media-queue.ts
 */

import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  MediaInspectionQueue,
  createPersistentMediaInspectionQueue,
} from "../scripts/media-inspection-queue.js";
import type { ReplyMediaContext } from "../scripts/reply-strategy.js";

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>): Promise<void> {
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

async function main(): Promise<void> {
  console.log("\n🧪  Media Inspection Queue tests\n");

  const queue = new MediaInspectionQueue();

  const gifNoContext: ReplyMediaContext[] = [
    {
      kind: "animated_gif",
      source: "mention",
      tweetId: "123",
      previewImageUrl: "https://pbs.twimg.com/tweet_video_thumb/example.jpg",
    },
  ];

  await test("adds entry that needs visual analysis", () => {
    const entry = queue.add({
      tweetId: "123",
      author: "testuser",
      text: "check this gif",
      media: gifNoContext,
    });
    assert.equal(entry.status, "pending");
    assert.equal(queue.size(), 1);
  });

  await test("rejects entry that does not need analysis", () => {
    const goodMedia: ReplyMediaContext[] = [
      {
        kind: "photo",
        source: "mention",
        tweetId: "456",
        altText: "A builder dashboard screenshot with public status counts",
      },
    ];
    assert.throws(() => {
      queue.add({
        tweetId: "456",
        author: "testuser2",
        text: "nice image",
        media: goodMedia,
      });
    });
  });

  await test("peek returns pending entry", () => {
    const pending = queue.peek();
    assert.ok(pending);
    assert.equal(pending?.tweetId, "123");
  });

  await test("markAnalyzed updates status", () => {
    const success = queue.markAnalyzed("123");
    assert.equal(success, true);
    assert.equal(queue.size(), 0);
  });

  await test("persistent queue writes review entries to disk", async () => {
    const root = await mkdtemp(join(tmpdir(), "d0xed-media-queue-"));
    const queuePath = resolve(root, "media-inspection-queue.json");

    try {
      const persistentQueue = await createPersistentMediaInspectionQueue(queuePath);
      const entry = await persistentQueue.add({
        tweetId: "789",
        author: "mediauser",
        text: "opaque gif needs review",
        media: gifNoContext,
      });

      assert.equal(entry.status, "pending");
      assert.equal(persistentQueue.size(), 1);

      const raw = JSON.parse(await readFile(queuePath, "utf-8"));
      assert.equal(Array.isArray(raw), true);
      assert.equal(raw[0].tweetId, "789");
      assert.equal(raw[0].status, "pending");
      assert.equal(raw[0].media[0].kind, "animated_gif");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
