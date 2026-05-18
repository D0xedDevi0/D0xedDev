import { strict as assert } from "node:assert";

import { planVisualAttachment } from "../skills/social-engine/scripts/visual-engine-plan";
import {
  generateVisualMedia,
  type VisualMediaProviderClient,
} from "../skills/social-engine/scripts/visual-media-provider";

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
  const sample = {
    text: "GM builders — Base-blue agent rails are online.",
    style: "alpha",
    topic: "Base builders",
    platform: "twitter",
  };

  await test("disabled visual plan is skipped without provider call", async () => {
    let calls = 0;
    const plan = planVisualAttachment({
      ...sample,
      visualEngineEnabled: false,
      falApiKeyConfigured: true,
      socialDryRun: false,
    });

    const result = await generateVisualMedia(plan, {
      provider: "fal-ai",
      allowProviderCall: true,
      apiKeyConfigured: true,
      client: {
        generateImage: async () => {
          calls += 1;
          return { assetUrl: "https://cdn.example/nope.png" };
        },
      },
    });

    assert.equal(calls, 0);
    assert.equal(result.status, "skipped");
    assert.match(result.reason ?? "", /VISUAL_ENGINE_ENABLED|disabled/i);
  });

  await test("dry-run visual plan is planned without provider call", async () => {
    let calls = 0;
    const plan = planVisualAttachment({
      ...sample,
      visualEngineEnabled: true,
      falApiKeyConfigured: true,
      socialDryRun: true,
    });

    const result = await generateVisualMedia(plan, {
      provider: "fal-ai",
      allowProviderCall: true,
      apiKeyConfigured: true,
      client: {
        generateImage: async () => {
          calls += 1;
          return { assetUrl: "https://cdn.example/nope.png" };
        },
      },
    });

    assert.equal(calls, 0);
    assert.equal(result.status, "planned");
    assert.ok(result.prompt?.includes("Base-blue"));
  });

  await test("generate plan with missing api key blocks fail-closed", async () => {
    const plan = planVisualAttachment({
      ...sample,
      visualEngineEnabled: true,
      falApiKeyConfigured: true,
      socialDryRun: false,
    });

    const result = await generateVisualMedia(plan, {
      provider: "fal-ai",
      allowProviderCall: true,
      apiKeyConfigured: false,
    });

    assert.equal(result.status, "blocked");
    assert.match(result.reason ?? "", /api key/i);
  });

  await test("generate plan without explicit provider permission blocks fail-closed", async () => {
    const plan = planVisualAttachment({
      ...sample,
      visualEngineEnabled: true,
      falApiKeyConfigured: true,
      socialDryRun: false,
    });

    const result = await generateVisualMedia(plan, {
      provider: "fal-ai",
      allowProviderCall: false,
      apiKeyConfigured: true,
    });

    assert.equal(result.status, "blocked");
    assert.match(result.reason ?? "", /not allowed/i);
  });

  await test("generate plan with fake provider returns generated asset metadata", async () => {
    const plan = planVisualAttachment({
      ...sample,
      visualEngineEnabled: true,
      falApiKeyConfigured: true,
      socialDryRun: false,
    });
    const client: VisualMediaProviderClient = {
      generateImage: async (input) => {
        assert.ok(input.prompt.includes("D0xedDev"));
        assert.equal(input.aspectRatio, "landscape");
        return {
          assetUrl: "https://cdn.example/generated.png",
          width: 1344,
          height: 768,
        };
      },
    };

    const result = await generateVisualMedia(plan, {
      provider: "fal-ai",
      allowProviderCall: true,
      apiKeyConfigured: true,
      client,
    });

    assert.equal(result.status, "generated");
    assert.equal(result.assetUrl, "https://cdn.example/generated.png");
    assert.equal(result.width, 1344);
    assert.equal(result.height, 768);
    assert.doesNotMatch(JSON.stringify(result), /api[_-]?key|secret-token/i);
  });

  await test("provider exceptions return failed result without throwing secrets", async () => {
    const plan = planVisualAttachment({
      ...sample,
      visualEngineEnabled: true,
      falApiKeyConfigured: true,
      socialDryRun: false,
    });

    const result = await generateVisualMedia(plan, {
      provider: "fal-ai",
      allowProviderCall: true,
      apiKeyConfigured: true,
      client: {
        generateImage: async () => {
          throw new Error("upstream rejected secret-token-123");
        },
      },
    });

    assert.equal(result.status, "failed");
    assert.doesNotMatch(result.reason ?? "", /secret-token-123/);
  });

  console.log("visual media provider checks passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
