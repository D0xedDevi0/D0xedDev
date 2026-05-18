import { strict as assert } from "node:assert";

import {
  buildFalVisualMediaClient,
  buildFalVisualMediaRuntimeConfig,
  resolveFalImageResult,
} from "../skills/social-engine/scripts/fal-visual-media-client";

async function test(name: string, fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn();
    console.log(`ok - ${name}`);
  } catch (err) {
    console.error(`not ok - ${name}`);
    throw err;
  }
}

async function main() {
  await test("runtime config blocks by default without explicit visual provider approval", () => {
    const config = buildFalVisualMediaRuntimeConfig({
      VISUAL_ENGINE_ENABLED: "true",
      VISUAL_MEDIA_PROVIDER_CALLS_ENABLED: "true",
      FAL_AI_API_KEY: "fal-secret",
      SOCIAL_DRY_RUN: "false",
    });

    assert.equal(config.allowProviderCall, false);
    assert.match(config.reason ?? "", /VISUAL_MEDIA_PROVIDER_APPROVED/i);
  });

  await test("runtime config blocks when visual engine disabled", () => {
    const config = buildFalVisualMediaRuntimeConfig({
      VISUAL_ENGINE_ENABLED: "false",
      VISUAL_MEDIA_PROVIDER_CALLS_ENABLED: "true",
      VISUAL_MEDIA_PROVIDER_APPROVED: "APPROVE VISUAL GENERATION",
      FAL_AI_API_KEY: "fal-secret",
      SOCIAL_DRY_RUN: "false",
    });

    assert.equal(config.allowProviderCall, false);
    assert.equal(config.apiKeyConfigured, true);
    assert.match(config.reason ?? "", /VISUAL_ENGINE_ENABLED/i);
  });

  await test("runtime config blocks in social dry-run", () => {
    const config = buildFalVisualMediaRuntimeConfig({
      VISUAL_ENGINE_ENABLED: "true",
      VISUAL_MEDIA_PROVIDER_CALLS_ENABLED: "true",
      VISUAL_MEDIA_PROVIDER_APPROVED: "APPROVE VISUAL GENERATION",
      FAL_AI_API_KEY: "fal-secret",
      SOCIAL_DRY_RUN: "true",
    });

    assert.equal(config.allowProviderCall, false);
    assert.match(config.reason ?? "", /SOCIAL_DRY_RUN/i);
  });

  await test("runtime config blocks when per-run budget is zero", () => {
    const config = buildFalVisualMediaRuntimeConfig({
      VISUAL_ENGINE_ENABLED: "true",
      VISUAL_MEDIA_PROVIDER_CALLS_ENABLED: "true",
      VISUAL_MEDIA_PROVIDER_APPROVED: "APPROVE VISUAL GENERATION",
      FAL_AI_API_KEY: "fal-secret",
      SOCIAL_DRY_RUN: "false",
      VISUAL_MEDIA_MAX_IMAGES_PER_RUN: "0",
    });

    assert.equal(config.allowProviderCall, false);
    assert.match(config.reason ?? "", /budget|MAX_IMAGES/i);
  });

  await test("runtime config allows only when all paid-provider gates pass", () => {
    const config = buildFalVisualMediaRuntimeConfig({
      VISUAL_ENGINE_ENABLED: "true",
      VISUAL_MEDIA_PROVIDER_CALLS_ENABLED: "true",
      VISUAL_MEDIA_PROVIDER_APPROVED: "APPROVE VISUAL GENERATION",
      FAL_AI_API_KEY: "fal-secret",
      SOCIAL_DRY_RUN: "false",
      VISUAL_MEDIA_MAX_IMAGES_PER_RUN: "1",
      FAL_AI_MODEL_ID: "fal-ai/flux/schnell",
    });

    assert.equal(config.allowProviderCall, true);
    assert.equal(config.apiKeyConfigured, true);
    assert.equal(config.provider, "fal-ai");
    assert.equal(config.modelId, "fal-ai/flux/schnell");
    assert.equal(config.maxImagesPerRun, 1);
    assert.equal(config.reason, undefined);
  });

  await test("resolveFalImageResult handles Fal images array output", () => {
    const resolved = resolveFalImageResult({
      images: [
        {
          url: "https://fal.media/files/d0xed.png",
          width: 1344,
          height: 768,
        },
      ],
    });

    assert.equal(resolved.assetUrl, "https://fal.media/files/d0xed.png");
    assert.equal(resolved.width, 1344);
    assert.equal(resolved.height, 768);
  });

  await test("resolveFalImageResult handles direct image object output", () => {
    const resolved = resolveFalImageResult({
      image: {
        url: "https://fal.media/files/direct.png",
        width: 1024,
        height: 576,
      },
    });

    assert.equal(resolved.assetUrl, "https://fal.media/files/direct.png");
    assert.equal(resolved.width, 1024);
    assert.equal(resolved.height, 576);
  });

  await test("Fal client uses fetch with authorization and sanitized request body", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const client = buildFalVisualMediaClient({
      apiKey: "fal-secret-token",
      modelId: "fal-ai/flux/schnell",
      fetchImpl: async (url, init) => {
        calls.push({ url: String(url), init: init ?? {} });
        return new Response(
          JSON.stringify({
            images: [
              {
                url: "https://fal.media/files/client.png",
                width: 1344,
                height: 768,
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    });

    const result = await client.generateImage({
      prompt: "D0xedDev image prompt",
      aspectRatio: "landscape",
    });

    assert.equal(result.assetUrl, "https://fal.media/files/client.png");
    assert.equal(result.width, 1344);
    assert.equal(result.height, 768);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://fal.run/fal-ai/flux/schnell");
    assert.equal(
      (calls[0].init.headers as Record<string, string>).Authorization,
      "Key fal-secret-token",
    );
    const body = JSON.parse(String(calls[0].init.body));
    assert.equal(body.prompt, "D0xedDev image prompt");
    assert.equal(body.image_size, "landscape_16_9");
    assert.equal(body.num_images, 1);
    assert.equal(body.output_format, "png");
  });

  await test("Fal client error messages do not leak API key or raw URL", async () => {
    const client = buildFalVisualMediaClient({
      apiKey: "fal-secret-token",
      fetchImpl: async () =>
        new Response(
          JSON.stringify({ error: "bad token fal-secret-token at https://private.example" }),
          { status: 401, headers: { "content-type": "application/json" } },
        ),
    });

    await assert.rejects(
      () => client.generateImage({ prompt: "test", aspectRatio: "landscape" }),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.match(err.message, /Fal image generation failed/);
        assert.doesNotMatch(err.message, /fal-secret-token|private\.example/i);
        return true;
      },
    );
  });

  console.log("fal visual media client checks passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
