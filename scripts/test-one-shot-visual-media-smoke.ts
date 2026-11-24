import { strict as assert } from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import {
  runOneShotVisualMediaSmoke,
  type OneShotVisualMediaSmokeInput,
} from "../skills/social-engine/scripts/one-shot-visual-media-smoke";
import { readVisualMediaAssetReceipts } from "../skills/social-engine/scripts/visual-media-assets";

async function test(name: string, fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn();
    console.log(`ok - ${name}`);
  } catch (err) {
    console.error(`not ok - ${name}`);
    throw err;
  }
}

const input: OneShotVisualMediaSmokeInput = {
  text: "GM Base builders — shipping D0xedDev visual rails with receipt-first safety.",
  style: "cinematic builder alpha",
  topic: "visual generation smoke",
  platform: "twitter",
};

async function main() {
  await test("one-shot smoke defaults to blocked receipt with no provider call", async () => {
    const dir = await mkdtemp(join(tmpdir(), "visual-smoke-"));
    try {
      let calls = 0;
      const receiptsPath = join(dir, "visual-media-assets.json");
      const result = await runOneShotVisualMediaSmoke(input, {
        receiptsPath,
        env: {
          VISUAL_ENGINE_ENABLED: "true",
          SOCIAL_DRY_RUN: "false",
          VISUAL_MEDIA_PROVIDER_CALLS_ENABLED: "true",
          FAL_AI_API_KEY: "configured-but-not-used",
        },
        client: {
          generateImage: async () => {
            calls += 1;
            return { assetUrl: "https://fal.media/files/should-not-happen.png" };
          },
        },
        now: "2026-05-18T16:00:00.000Z",
      });

      assert.equal(calls, 0);
      assert.equal(result.runtimeConfig.allowProviderCall, false);
      assert.equal(result.status, "blocked");
      assert.equal(result.receipt?.status, "blocked");
      assert.match(result.reason ?? "", /APPROVE VISUAL GENERATION/i);
      assert.equal(result.attachmentMetadata?.ready, false);
      assert.equal(result.attachmentMetadata?.uploadEnabled, false);

      const file = await readVisualMediaAssetReceipts(receiptsPath);
      assert.equal(file.receipts.length, 1);
      assert.equal(file.receipts[0].status, "blocked");
      assert.doesNotMatch(JSON.stringify(file), /GM Base builders|configured-but-not-used/i);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  await test("one-shot smoke can run injected provider only when all gates pass", async () => {
    const dir = await mkdtemp(join(tmpdir(), "visual-smoke-"));
    try {
      let calls = 0;
      let observedPrompt: string | undefined;
      let observedAspect: string | undefined;
      const receiptsPath = join(dir, "visual-media-assets.json");
      const result = await runOneShotVisualMediaSmoke(input, {
        receiptsPath,
        env: {
          VISUAL_ENGINE_ENABLED: "true",
          SOCIAL_DRY_RUN: "false",
          VISUAL_MEDIA_PROVIDER_CALLS_ENABLED: "true",
          VISUAL_MEDIA_PROVIDER_APPROVED: "APPROVE VISUAL GENERATION",
          VISUAL_MEDIA_MAX_IMAGES_PER_RUN: "1",
          FAL_AI_API_KEY: "configured-but-not-stored",
          FAL_AI_MODEL_ID: "fal-ai/flux/schnell",
        },
        client: {
          generateImage: async (request) => {
            calls += 1;
            observedPrompt = request.prompt;
            observedAspect = request.aspectRatio;
            return {
              assetUrl: "https://fal.media/files/d0xed-smoke.png",
              width: 1344,
              height: 768,
            };
          },
        },
        now: "2026-05-18T16:01:00.000Z",
      });

      assert.equal(calls, 1);
      assert.ok(observedPrompt?.includes("D0xedDev"), "prompt carries the on-brand seed");
      // "cinematic builder alpha" is not a live lane key, so the plan takes the
      // documented square fallback (see resolveLaneAspectRatio).
      assert.equal(observedAspect, "square", "unmapped style falls back to the square lane");
      assert.equal(result.runtimeConfig.allowProviderCall, true);
      assert.equal(result.status, "generated");
      assert.equal(result.receipt?.status, "generated");
      assert.equal(result.receipt?.assetUrl, "https://fal.media/files/d0xed-smoke.png");
      assert.equal(result.attachmentMetadata?.ready, true);
      assert.equal(result.attachmentMetadata?.uploadEnabled, false);
      assert.equal(result.platformPostOptions?.mediaIds, undefined);

      const file = await readVisualMediaAssetReceipts(receiptsPath);
      assert.equal(file.receipts.length, 1);
      assert.equal(file.receipts[0].status, "generated");
      assert.equal(file.receipts[0].assetUrl, "https://fal.media/files/d0xed-smoke.png");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  console.log("one-shot visual media smoke checks passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
