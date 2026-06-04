/**
 * Social Engine — X media context tests
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-x-media-context.ts
 */

import assert from "node:assert/strict";
import { buildMentionMediaContext } from "../scripts/mention-monitor.js";
import { buildMediaMap, mapTweetMedia } from "../scripts/twitter-client.js";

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

async function main(): Promise<void> {
  console.log("\n🧪  X media context tests\n");

  await test("X media map normalizes photo, GIF, and video payloads", () => {
    const mediaByKey = buildMediaMap([
      {
        media_key: "m-photo",
        type: "photo",
        url: "https://pbs.twimg.com/media/photo.jpg",
        alt_text: "Base meme with DEVIO eyes over x402 checkout",
      },
      {
        media_key: "m-gif",
        type: "animated_gif",
        preview_image_url: "https://pbs.twimg.com/tweet_video_thumb/gif.jpg",
      },
      {
        media_key: "m-video",
        type: "video",
        preview_image_url: "https://pbs.twimg.com/ext_tw_video_thumb/video.jpg",
        duration_ms: 12345,
      },
      {
        media_key: "m-weird",
        type: "carousel",
      },
    ]);

    const mapped = mapTweetMedia(
      { attachments: { media_keys: ["m-photo", "m-gif", "m-video", "m-weird"] } },
      mediaByKey,
    );

    assert.equal(mapped?.length, 4);
    assert.deepEqual(
      mapped?.map((item) => item.type),
      ["photo", "animated_gif", "video", "unknown"],
    );
    assert.equal(mapped?.[0]?.altText, "Base meme with DEVIO eyes over x402 checkout");
    assert.equal(mapped?.[2]?.durationMs, 12345);
  });

  await test("missing media keys do not create empty media arrays", () => {
    const mapped = mapTweetMedia(
      { attachments: { media_keys: ["missing"] } },
      buildMediaMap([]),
    );

    assert.equal(mapped, undefined);
  });

  await test("mention media maps into reply-generation media context", () => {
    const context = buildMentionMediaContext({
      id: "2062000000000000001",
      text: "@D0xedDevi0 thoughts on this Base GIF?",
      media: [
        {
          mediaKey: "m-gif",
          type: "animated_gif",
          previewImageUrl: "https://pbs.twimg.com/tweet_video_thumb/gif.jpg",
        },
      ],
    });

    assert.deepEqual(context, [
      {
        kind: "animated_gif",
        source: "mention",
        tweetId: "2062000000000000001",
        altText: undefined,
        previewImageUrl: "https://pbs.twimg.com/tweet_video_thumb/gif.jpg",
        url: undefined,
        durationMs: undefined,
      },
    ]);
  });

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
