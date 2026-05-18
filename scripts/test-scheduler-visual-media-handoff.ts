import { strict as assert } from "node:assert";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { planVisualAttachment } from "../skills/social-engine/scripts/visual-engine-plan";
import {
  maybeGenerateVisualMediaForContent,
  maybeGenerateVisualMediaForContentWithTimeout,
  type SchedulerVisualMediaProviderClient,
} from "../skills/social-engine/scripts/scheduler";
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

async function main() {
  const sampleContent = {
    text: "Base-blue visual engine shipping with receipt-first rails.",
    style: "alpha" as const,
    topic: "visual engine",
    generatedAt: "2026-05-18T15:00:00.000Z",
    visualPlan: planVisualAttachment({
      text: "Base-blue visual engine shipping with receipt-first rails.",
      style: "alpha",
      topic: "visual engine",
      platform: "twitter",
      visualEngineEnabled: true,
      falApiKeyConfigured: true,
      socialDryRun: false,
    }),
  };

  await test("missing visual plan skips handoff without writing receipts", async () => {
    const dir = await mkdtemp(join(tmpdir(), "scheduler-visual-"));
    try {
      const receiptsPath = join(dir, "visual-media-assets.json");
      const result = await maybeGenerateVisualMediaForContent(
        { ...sampleContent, visualPlan: undefined },
        {
          receiptsPath,
          allowProviderCall: true,
          apiKeyConfigured: true,
        },
      );

      assert.equal(result.status, "skipped");
      assert.equal(result.receipt, undefined);
      assert.deepEqual(await readVisualMediaAssetReceipts(receiptsPath), {
        receipts: [],
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  await test("dry-run visual plan records planned receipt without provider call", async () => {
    const dir = await mkdtemp(join(tmpdir(), "scheduler-visual-"));
    try {
      let calls = 0;
      const receiptsPath = join(dir, "visual-media-assets.json");
      const result = await maybeGenerateVisualMediaForContent(
        {
          ...sampleContent,
          visualPlan: planVisualAttachment({
            text: sampleContent.text,
            style: sampleContent.style,
            topic: sampleContent.topic,
            platform: "twitter",
            visualEngineEnabled: true,
            falApiKeyConfigured: true,
            socialDryRun: true,
          }),
        },
        {
          receiptsPath,
          allowProviderCall: true,
          apiKeyConfigured: true,
          client: {
            generateImage: async () => {
              calls += 1;
              return { assetUrl: "https://cdn.example/nope.png" };
            },
          },
        },
      );

      assert.equal(calls, 0);
      assert.equal(result.status, "planned");
      assert.equal(result.receipt?.status, "planned");
      assert.equal(result.receipt?.platform, "twitter");
      assert.equal(result.receipt?.aspectRatio, "landscape");

      const file = await readVisualMediaAssetReceipts(receiptsPath);
      assert.equal(file.receipts.length, 1);
      assert.equal(file.receipts[0].status, "planned");
      assert.doesNotMatch(JSON.stringify(file), /Base-blue visual engine shipping/i);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  await test("generate visual plan stores generated asset receipt via injected provider", async () => {
    const dir = await mkdtemp(join(tmpdir(), "scheduler-visual-"));
    try {
      let calls = 0;
      const receiptsPath = join(dir, "visual-media-assets.json");
      const client: SchedulerVisualMediaProviderClient = {
        generateImage: async (input) => {
          calls += 1;
          assert.ok(input.prompt.includes("D0xedDev"));
          assert.equal(input.aspectRatio, "landscape");
          return {
            assetUrl: "https://cdn.example/generated-card.png",
            width: 1344,
            height: 768,
          };
        },
      };

      const result = await maybeGenerateVisualMediaForContent(sampleContent, {
        receiptsPath,
        provider: "fake-provider",
        allowProviderCall: true,
        apiKeyConfigured: true,
        client,
        now: "2026-05-18T15:01:00.000Z",
      });

      assert.equal(calls, 1);
      assert.equal(result.status, "generated");
      assert.equal(result.receipt?.provider, "fake-provider");
      assert.equal(result.receipt?.status, "generated");
      assert.equal(result.receipt?.assetUrl, "https://cdn.example/generated-card.png");
      assert.equal(result.receipt?.width, 1344);
      assert.equal(result.receipt?.height, 768);

      const raw = await readFile(receiptsPath, "utf-8");
      assert.match(raw, /generated-card\.png/);
      assert.doesNotMatch(raw, /D0xedDev \/ DEVIO branded social image/i);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  await test("generate visual plan blocked by runtime gate records blocked receipt", async () => {
    const dir = await mkdtemp(join(tmpdir(), "scheduler-visual-"));
    try {
      let calls = 0;
      const receiptsPath = join(dir, "visual-media-assets.json");
      const result = await maybeGenerateVisualMediaForContent(sampleContent, {
        receiptsPath,
        provider: "fake-provider",
        allowProviderCall: false,
        apiKeyConfigured: true,
        client: {
          generateImage: async () => {
            calls += 1;
            return { assetUrl: "https://cdn.example/nope.png" };
          },
        },
      });

      assert.equal(calls, 0);
      assert.equal(result.status, "blocked");
      assert.equal(result.receipt?.status, "blocked");
      assert.match(result.receipt?.reason ?? "", /not allowed/i);

      const file = await readVisualMediaAssetReceipts(receiptsPath);
      assert.equal(file.receipts.length, 1);
      assert.equal(file.receipts[0].status, "blocked");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  await test("default scheduler gates block injected provider when visual engine disabled", async () => {
    const original = { ...process.env };
    const dir = await mkdtemp(join(tmpdir(), "scheduler-visual-"));
    try {
      process.env = {
        ...original,
        VISUAL_ENGINE_ENABLED: "false",
        SOCIAL_DRY_RUN: "false",
        VISUAL_MEDIA_PROVIDER_CALLS_ENABLED: "true",
        VISUAL_MEDIA_PROVIDER_APPROVED: "APPROVE VISUAL GENERATION",
        VISUAL_MEDIA_MAX_IMAGES_PER_RUN: "1",
        FAL_AI_API_KEY: "configured-test-key",
      };
      let calls = 0;
      const receiptsPath = join(dir, "visual-media-assets.json");
      const result = await maybeGenerateVisualMediaForContent(sampleContent, {
        receiptsPath,
        client: {
          generateImage: async () => {
            calls += 1;
            return { assetUrl: "https://cdn.example/nope.png" };
          },
        },
      });

      assert.equal(calls, 0);
      assert.equal(result.status, "blocked");
      assert.match(result.receipt?.reason ?? result.reason ?? "", /VISUAL_ENGINE_ENABLED/i);
    } finally {
      process.env = original;
      await rm(dir, { recursive: true, force: true });
    }
  });

  await test("default scheduler gates block injected provider when per-run budget is zero", async () => {
    const original = { ...process.env };
    const dir = await mkdtemp(join(tmpdir(), "scheduler-visual-"));
    try {
      process.env = {
        ...original,
        VISUAL_ENGINE_ENABLED: "true",
        SOCIAL_DRY_RUN: "false",
        VISUAL_MEDIA_PROVIDER_CALLS_ENABLED: "true",
        VISUAL_MEDIA_PROVIDER_APPROVED: "APPROVE VISUAL GENERATION",
        VISUAL_MEDIA_MAX_IMAGES_PER_RUN: "0",
        FAL_AI_API_KEY: "configured-test-key",
      };
      let calls = 0;
      const receiptsPath = join(dir, "visual-media-assets.json");
      const result = await maybeGenerateVisualMediaForContent(sampleContent, {
        receiptsPath,
        client: {
          generateImage: async () => {
            calls += 1;
            return { assetUrl: "https://cdn.example/nope.png" };
          },
        },
      });

      assert.equal(calls, 0);
      assert.equal(result.status, "blocked");
      assert.match(result.receipt?.reason ?? result.reason ?? "", /budget|MAX_IMAGES/i);
    } finally {
      process.env = original;
      await rm(dir, { recursive: true, force: true });
    }
  });

  await test("scheduler timeout defers slow visual handoff so text posting can continue", async () => {
    let resolved = false;
    let lateResult;
    const result = await maybeGenerateVisualMediaForContentWithTimeout(sampleContent, {
      timeoutMs: 5,
      handoff: async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        resolved = true;
        return { status: "generated" as const };
      },
      onLateResult: (value) => {
        lateResult = value;
      },
    });

    assert.equal(result.status, "skipped");
    assert.match(result.reason ?? "", /deferred|continue/i);
    assert.equal(resolved, false);

    await new Promise((resolve) => setTimeout(resolve, 75));
    assert.equal(resolved, true);
    assert.equal(lateResult?.status, "generated");
  });

  console.log("scheduler visual media handoff checks passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
