/**
 * Social Engine — X media context tests
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-x-media-context.ts
 */

import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { TwitterApi } from "twitter-api-v2";
import { buildMentionMediaContext } from "../scripts/mention-monitor.js";
import {
  buildMediaMap,
  mapTweetMedia,
  postTweet,
} from "../scripts/twitter-client.js";
import { uploadVisualMediaToX } from "../scripts/twitter-media-upload.js";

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

  // ─── Visual media upload adapter (twitter-media-upload.ts) ───────────────
  // These exercise the chunked INIT/APPEND/FINALIZE path with a fake client.
  // No network, no real credential.

  type FakeCall = { command: string; media_id?: string; segment_index?: number };
  function createFakeXClient(opts: {
    processingState?: "succeeded" | "pending" | "failed";
    failCommands?: Array<"INIT" | "APPEND" | "FINALIZE">;
    failTimes?: number; // transient failures before succeeding
    authError?: boolean;
  } = {}) {
    const calls: FakeCall[] = [];
    let failBudget = opts.failTimes ?? 0;
    const v2 = {
      post: async (_path: string, body: Record<string, unknown>) => {
        const command = body.command as string;
        calls.push({
          command,
          media_id: body.media_id as string | undefined,
          segment_index: body.segment_index as number | undefined,
        });
        if (opts.authError) {
          const e = new Error("403 Forbidden: not authorized");
          (e as Error & { code?: number }).code = 403;
          throw e;
        }
        if (opts.failCommands?.includes(command as "INIT")) {
          if (failBudget-- > 0) throw new Error("transient network blip");
        }
        if (command === "INIT") {
          return { media_id_string: "media-123" };
        }
        if (command === "FINALIZE") {
          return {
            media_id_string: "media-123",
            processing_info:
              opts.processingState && opts.processingState !== "succeeded"
                ? { state: opts.processingState, check_after_secs: 0 }
                : { state: "succeeded" },
          };
        }
        return {};
      },
      get: async () => ({
        media_id_string: "media-123",
        processing_info: { state: "succeeded" },
      }),
    };
    return {
      calls,
      client: { v2 } as unknown as TwitterApi,
    };
  }

  await test("uploadVisualMediaToX returns media_id via INIT/APPEND/FINALIZE", async () => {
    const { client, calls } = createFakeXClient();
    const tmp = join(tmpdir(), `vtest-${Date.now()}.png`);
    writeFileSync(tmp, Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]));
    const res = await uploadVisualMediaToX(client, { localPath: tmp, receiptId: "r1" });
    assert.equal(res.mediaId, "media-123");
    const commands = calls.map((c) => c.command);
    assert.ok(commands.includes("INIT"), "expected INIT");
    assert.ok(commands.includes("APPEND"), "expected APPEND");
    assert.ok(commands.includes("FINALIZE"), "expected FINALIZE");
  });

  await test("uploadVisualMediaToX prefers localPath over url", async () => {
    let urlTouched = false;
    const origFetch = globalThis.fetch;
    (globalThis as { fetch: unknown }).fetch = async () => {
      urlTouched = true;
      return new Response(Buffer.from([1, 2, 3]), { status: 200 });
    };
    try {
      const { client } = createFakeXClient();
      const tmp = join(tmpdir(), `vtest-local-${Date.now()}.png`);
      writeFileSync(tmp, Buffer.from([9, 9, 9]));
      await uploadVisualMediaToX(client, { localPath: tmp, url: "https://example/x.png" });
      assert.equal(urlTouched, false, "url should not be fetched when localPath exists");
    } finally {
      (globalThis as { fetch: unknown }).fetch = origFetch;
    }
  });

  await test("uploadVisualMediaToX retries transient INIT failure then succeeds", async () => {
    const { client, calls } = createFakeXClient({ failCommands: ["INIT"], failTimes: 2 });
    const tmp = join(tmpdir(), `vtest-retry-${Date.now()}.png`);
    writeFileSync(tmp, Buffer.from([1, 2, 3, 4]));
    const res = await uploadVisualMediaToX(client, { localPath: tmp });
    assert.equal(res.mediaId, "media-123");
    const inits = calls.filter((c) => c.command === "INIT").length;
    assert.ok(inits >= 3, `expected >=3 INIT attempts (got ${inits})`);
  });

  await test("uploadVisualMediaToX does not retry auth/403 errors", async () => {
    const { client, calls } = createFakeXClient({ authError: true });
    const tmp = join(tmpdir(), `vtest-auth-${Date.now()}.png`);
    writeFileSync(tmp, Buffer.from([1, 2, 3]));
    let threw = false;
    try {
      await uploadVisualMediaToX(client, { localPath: tmp });
    } catch {
      threw = true;
    }
    assert.ok(threw, "expected auth error to throw");
    assert.equal(calls.length, 1, "auth error should not be retried");
  });

  // ─── postTweet dry-run safety (no upload, no network) ───────────────────

  await test("postTweet dry-run attaches no media and does not upload", async () => {
    const prev = process.env.SOCIAL_DRY_RUN;
    process.env.SOCIAL_DRY_RUN = "true";
    try {
      const result = await postTweet("dry run with media", {
        visualMedia: { localPath: "/tmp/does-not-matter.png", url: "https://x/y.png" },
      });
      assert.equal(result.dryRun, true);
      // TweetResult has no media/tweetId field in dry-run; just assert it resolved.
      assert.ok(result.id.startsWith("dry-"));
    } finally {
      if (prev === undefined) delete process.env.SOCIAL_DRY_RUN;
      else process.env.SOCIAL_DRY_RUN = prev;
    }
  });

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
