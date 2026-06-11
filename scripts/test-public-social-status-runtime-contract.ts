import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { GET } from "../app/api/social/status/route";

const ORIGINAL_CWD = process.cwd();
const ORIGINAL_ENV = { ...process.env };
const ORIGINAL_FETCH = globalThis.fetch;

type FetchPayload = Record<string, unknown> | null;

async function withRuntimeFixture(
  fixture: {
    postedTweets?: unknown;
    replyQueue?: unknown;
    mediaInspectionQueue?: unknown;
    env?: NodeJS.ProcessEnv;
    appPlanePayload?: FetchPayload;
    appPlaneOk?: boolean;
  },
  fn: (root: string) => Promise<void>,
) {
  const root = await mkdtemp(join(tmpdir(), "d0xed-public-social-status-"));
  try {
    process.chdir(root);
    process.env = { ...ORIGINAL_ENV, ...fixture.env };
    globalThis.fetch = (async () => {
      if (fixture.appPlanePayload === null) {
        throw new Error("app-plane unavailable in fixture");
      }

      return Response.json(fixture.appPlanePayload ?? {}, {
        status: fixture.appPlaneOk === false ? 503 : 200,
      });
    }) as typeof fetch;

    const dataDir = resolve(root, "skills/social-engine/data");
    await mkdir(dataDir, { recursive: true });

    if ("postedTweets" in fixture) {
      await writeFile(
        resolve(dataDir, "posted-tweets.json"),
        JSON.stringify(fixture.postedTweets),
      );
    }

    if ("replyQueue" in fixture) {
      await writeFile(
        resolve(dataDir, "reply-queue.json"),
        JSON.stringify(fixture.replyQueue),
      );
    }

    if ("mediaInspectionQueue" in fixture) {
      await writeFile(
        resolve(dataDir, "media-inspection-queue.json"),
        JSON.stringify(fixture.mediaInspectionQueue),
      );
    }

    await fn(root);
  } finally {
    process.chdir(ORIGINAL_CWD);
    process.env = ORIGINAL_ENV;
    globalThis.fetch = ORIGINAL_FETCH;
    await rm(root, { recursive: true, force: true });
  }
}

async function getSocialStatusJson(): Promise<Record<string, unknown>> {
  const response = await GET();
  assert.equal(response.status, 200);
  return (await response.json()) as Record<string, unknown>;
}

const TWITTER_ENV = {
  SOCIAL_DRY_RUN: "true",
  TWITTER_API_KEY: "fixture-api-key",
  TWITTER_API_SECRET: "fixture-api-secret",
  TWITTER_ACCESS_TOKEN: "fixture-access-token",
  TWITTER_ACCESS_SECRET: "fixture-access-secret",
};

const APP_PLANE_READY_PAYLOAD = {
  status: "success",
  data: {
    mode: "dry-run",
    twitterConnected: true,
    posting: {
      dryRun: true,
      intervalMinutes: 60,
    },
  },
};

const LEGACY_APP_PLANE_PAYLOAD = {
  status: "success",
  data: {
    killSwitch: { killed: false },
    circuitBreaker: { open: false },
    posting: {
      totalPosts: 0,
      lastPostAt: null,
    },
  },
};

async function main() {
  await withRuntimeFixture(
    {
      postedTweets: [],
      replyQueue: [],
      mediaInspectionQueue: [
        {
          tweetId: "opaque-media-pending-1",
          author: "do-not-expose-author",
          text: "do-not-expose raw queue text or https://private.example/media",
          media: {
            hasMedia: true,
            mediaType: "gif",
            hasAltText: false,
            hasDescription: false,
            hasVisualDescription: false,
            assetUrl: "https://private.example/media.gif",
            localPath: "/opt/data/private/media.gif",
            prompt: "do-not-expose prompt material",
          },
          queuedAt: "2026-06-10T15:00:00.000Z",
          status: "pending",
        },
        {
          tweetId: "opaque-media-analyzed-1",
          author: "analyzed-author",
          text: "analyzed private text",
          media: { hasMedia: true, mediaType: "image" },
          queuedAt: "2026-06-10T14:00:00.000Z",
          status: "analyzed",
        },
        {
          tweetId: "opaque-media-escalated-1",
          author: "escalated-author",
          text: "escalated private text",
          media: { hasMedia: true, mediaType: "video" },
          queuedAt: "2026-06-10T13:00:00.000Z",
          status: "escalated",
        },
      ],
      env: TWITTER_ENV,
      appPlanePayload: APP_PLANE_READY_PAYLOAD,
    },
    async () => {
      const payload = await getSocialStatusJson();

      assert.equal(payload.status, "ready");
      assert.equal(payload.mode, "dry-run");
      assert.equal(payload.twitterConnected, true);
      assert.equal(payload.lastPost, null);
      assert.equal(payload.postCount24h, 0);
      assert.equal(payload.mentionCount24h, 0);
      assert.deepEqual(payload.mediaReview, {
        pending: 1,
        analyzed: 1,
        escalated: 1,
        processed: 2,
        latestQueuedAt: "2026-06-10T15:00:00.000Z",
      });

      const serialized = JSON.stringify(payload);
      assert.equal(serialized.includes("opaque-media-pending-1"), false);
      assert.equal(serialized.includes("do-not-expose"), false);
      assert.equal(serialized.includes("assetUrl"), false);
      assert.equal(serialized.includes("localPath"), false);
      assert.equal(serialized.includes("private.example"), false);
      assert.equal(serialized.includes("prompt material"), false);
      assert.equal(payload.message, undefined);
    },
  );

  await withRuntimeFixture(
    {
      replyQueue: [],
      env: TWITTER_ENV,
      appPlanePayload: APP_PLANE_READY_PAYLOAD,
    },
    async () => {
      const payload = await getSocialStatusJson();

      assert.equal(payload.status, "ready");
      assert.equal(payload.mode, "dry-run");
      assert.equal(payload.twitterConnected, true);
      assert.equal(payload.postCount24h, 0);
      assert.equal(payload.message, undefined);
    },
  );

  await withRuntimeFixture(
    {
      replyQueue: [],
      env: TWITTER_ENV,
      appPlanePayload: LEGACY_APP_PLANE_PAYLOAD,
    },
    async () => {
      const payload = await getSocialStatusJson();

      assert.equal(payload.status, "ready");
      assert.equal(payload.mode, "dry-run");
      assert.equal(payload.twitterConnected, true);
      assert.equal(payload.message, undefined);
    },
  );

  await withRuntimeFixture(
    {
      replyQueue: [],
      env: TWITTER_ENV,
      appPlanePayload: {
        status: "success",
        data: {
          mode: "active",
          twitterConnected: false,
          posting: { dryRun: true },
        },
      },
    },
    async () => {
      const payload = await getSocialStatusJson();

      assert.equal(payload.status, "ready");
      assert.equal(payload.mode, "dry-run");
      assert.equal(payload.twitterConnected, false);
      assert.equal(payload.message, undefined);
    },
  );

  await withRuntimeFixture(
    {
      postedTweets: { raw: "not an array" },
      replyQueue: [],
      env: TWITTER_ENV,
      appPlanePayload: APP_PLANE_READY_PAYLOAD,
    },
    async () => {
      const payload = await getSocialStatusJson();

      assert.equal(payload.status, "degraded");
      assert.equal(payload.mode, "dry-run");
      assert.equal(payload.twitterConnected, true);
      assert.equal(payload.message, "Social receipts have an unexpected shape.");
    },
  );

  await withRuntimeFixture(
    {
      replyQueue: [],
      env: TWITTER_ENV,
      appPlanePayload: null,
    },
    async () => {
      const payload = await getSocialStatusJson();

      assert.equal(payload.status, "ready");
      assert.equal(payload.mode, "dry-run");
      assert.equal(payload.twitterConnected, true);
      assert.equal(payload.message, undefined);
    },
  );

  console.log("public social status runtime contract checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
