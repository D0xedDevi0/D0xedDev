import { strict as assert } from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import {
  appendVisualMediaAssetReceipt,
  buildMediaAssetReceipt,
  normalizeVisualMediaAssetReceipts,
  readVisualMediaAssetReceipts,
  type VisualMediaAssetReceipt,
} from "../skills/social-engine/scripts/visual-media-assets";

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
  const now = "2026-05-18T14:51:39.000Z";
  const prompt =
    "D0xedDev visual prompt with api_key=super-secret and https://private.example/path";

  await test("buildMediaAssetReceipt creates stable generated asset metadata", () => {
    const receipt = buildMediaAssetReceipt(
      {
        visualPlanId: "vp-alpha",
        provider: "fal-ai",
        status: "generated",
        prompt,
        assetUrl: "https://cdn.example/d0xed.png",
        platform: "twitter",
        aspectRatio: "landscape",
        width: 1344,
        height: 768,
      },
      { now },
    );

    assert.match(receipt.id, /^vma-/);
    assert.equal(receipt.visualPlanId, "vp-alpha");
    assert.equal(receipt.provider, "fal-ai");
    assert.equal(receipt.status, "generated");
    assert.equal(receipt.assetUrl, "https://cdn.example/d0xed.png");
    assert.equal(receipt.platform, "twitter");
    assert.equal(receipt.aspectRatio, "landscape");
    assert.equal(receipt.width, 1344);
    assert.equal(receipt.height, 768);
    assert.equal(receipt.createdAt, now);
    assert.match(receipt.promptHash, /^[a-f0-9]{64}$/);
    assert.doesNotMatch(JSON.stringify(receipt), /super-secret|private\.example/i);
  });

  await test("prompt hash is stable for equivalent prompt input", () => {
    const a = buildMediaAssetReceipt(
      {
        visualPlanId: "vp-alpha",
        provider: "fal-ai",
        status: "planned",
        prompt,
      },
      { now },
    );
    const b = buildMediaAssetReceipt(
      {
        visualPlanId: "vp-alpha",
        provider: "fal-ai",
        status: "planned",
        prompt,
      },
      { now },
    );

    assert.equal(a.promptHash, b.promptHash);
    assert.equal(a.id, b.id);
  });

  await test("normalizeVisualMediaAssetReceipts filters malformed receipts", () => {
    const valid: VisualMediaAssetReceipt = buildMediaAssetReceipt(
      {
        visualPlanId: "vp-valid",
        provider: "fal-ai",
        status: "planned",
        prompt: "Base-blue builder visual",
      },
      { now },
    );

    const normalized = normalizeVisualMediaAssetReceipts({
      receipts: [
        valid,
        { ...valid, id: 42 },
        { ...valid, status: "wat" },
        null,
      ],
    });

    assert.equal(normalized.receipts.length, 1);
    assert.deepEqual(normalized.receipts[0], valid);
  });

  await test("readVisualMediaAssetReceipts returns empty list for missing files", async () => {
    const dir = await mkdtemp(join(tmpdir(), "visual-assets-"));
    try {
      const missing = await readVisualMediaAssetReceipts(join(dir, "missing.json"));
      assert.deepEqual(missing, { receipts: [] });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  await test("appendVisualMediaAssetReceipt keeps newest-first and caps receipts", async () => {
    const dir = await mkdtemp(join(tmpdir(), "visual-assets-"));
    try {
      const path = join(dir, "receipts.json");
      const first = buildMediaAssetReceipt(
        {
          visualPlanId: "vp-first",
          provider: "fal-ai",
          status: "planned",
          prompt: "first prompt",
        },
        { now: "2026-05-18T14:51:39.000Z" },
      );
      const second = buildMediaAssetReceipt(
        {
          visualPlanId: "vp-second",
          provider: "fal-ai",
          status: "blocked",
          prompt: "second prompt",
          reason: "provider disabled",
        },
        { now: "2026-05-18T14:52:39.000Z" },
      );

      await appendVisualMediaAssetReceipt(path, first, 1);
      const file = await appendVisualMediaAssetReceipt(path, second, 1);

      assert.equal(file.receipts.length, 1);
      assert.equal(file.receipts[0].visualPlanId, "vp-second");
      assert.equal(file.receipts[0].reason, "provider disabled");

      const reread = await readVisualMediaAssetReceipts(path);
      assert.deepEqual(reread, file);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  console.log("visual media asset store checks passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
