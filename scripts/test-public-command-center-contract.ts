import { strict as assert } from "node:assert";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildPublicVisualMediaStatus,
  normalizeSocialStatusResponse,
  type PublicVisualMediaStatus,
} from "../app/lib/public-status";

const fixedNow = "2026-05-18T18:00:00.000Z";

async function main() {
  const visualMedia: PublicVisualMediaStatus = {
    mode: "ready",
    providerCallsEnabled: false,
    uploadEnabled: false,
    latestReceiptStatus: "generated",
    receiptCount24h: 3,
  };

  const status = normalizeSocialStatusResponse(
    {
      status: "ready",
      mode: "dry-run",
      lastPost: "2026-05-18T17:30:00.000Z",
      postCount24h: 2,
      mentionCount24h: 5,
      schedulerInterval: 30,
      twitterConnected: true,
      visualMedia,
    },
    fixedNow,
  );

  assert.deepEqual(status.visualMedia, visualMedia);
  assert.equal(status.visualMedia.providerCallsEnabled, false);
  assert.equal(status.visualMedia.uploadEnabled, false);
  assert.match(
    status.visualMedia.mode,
    /^(disabled|planned|ready|generated|degraded)$/,
  );

  const degraded = normalizeSocialStatusResponse(
    {
      status: "ready",
      mode: "active",
      visualMedia: {
        mode: "generated",
        providerCallsEnabled: true,
        uploadEnabled: true,
        latestReceiptStatus: "https://private.example/status",
        receiptCount24h: 1,
        prompt: "raw cyberpunk prompt should not leak",
        assetUrl: "https://private.example/media.png",
        localPath: "/tmp/private/media.png",
        apiKey: "secret-token",
      },
    },
    fixedNow,
  );

  assert.equal(degraded.visualMedia.providerCallsEnabled, false);
  assert.equal(degraded.visualMedia.uploadEnabled, false);
  assert.equal(degraded.visualMedia.mode, "generated");
  assert.equal(degraded.visualMedia.latestReceiptStatus, undefined);
  assert.equal(degraded.visualMedia.receiptCount24h, 1);

  const serialized = JSON.stringify(degraded);
  for (const forbidden of [
    "raw cyberpunk prompt",
    "assetUrl",
    "localPath",
    "apiKey",
    "secret-token",
    "private.example",
    "/tmp/private",
  ]) {
    assert.equal(serialized.includes(forbidden), false, `${forbidden} leaked`);
  }

  const tempDir = await mkdtemp(join(tmpdir(), "public-visual-contract-"));
  try {
    const receiptsPath = join(tempDir, "visual-media-assets.json");
    await writeFile(
      receiptsPath,
      JSON.stringify({
        receipts: [
          {
            id: "malformed-status",
            visualPlanId: "bad-plan",
            provider: "fal-ai",
            status: "https://private.example/status",
            promptHash: "c".repeat(64),
            createdAt: "not-a-date",
            assetUrl: "https://private.example/bad.png",
            localPath: "/tmp/private/bad.png",
          },
          {
            id: "old-generated",
            visualPlanId: "old-plan",
            provider: "fal-ai",
            status: "generated",
            promptHash: "a".repeat(64),
            createdAt: "2026-05-16T12:00:00.000Z",
            assetUrl: "https://private.example/old.png",
            localPath: "/tmp/private/old.png",
          },
          {
            id: "latest-planned",
            visualPlanId: "safe-plan",
            provider: "fal-ai",
            status: "planned",
            promptHash: "b".repeat(64),
            createdAt: "2026-05-18T17:00:00.000Z",
            assetUrl: "https://private.example/latest.png",
            localPath: "/tmp/private/latest.png",
          },
        ],
      }),
    );

    const fromReceipts = await buildPublicVisualMediaStatus(receiptsPath, {
      now: fixedNow,
      visualEngineEnabled: false,
    });
    assert.deepEqual(fromReceipts, {
      mode: "planned",
      providerCallsEnabled: false,
      uploadEnabled: false,
      latestReceiptStatus: "planned",
      receiptCount24h: 1,
    });

    const serializedReceipts = JSON.stringify(fromReceipts);
    for (const forbidden of [
      "assetUrl",
      "localPath",
      "private.example",
      "/tmp/private",
    ]) {
      assert.equal(
        serializedReceipts.includes(forbidden),
        false,
        `${forbidden} leaked from receipt summary`,
      );
    }

    assert.deepEqual(
      await buildPublicVisualMediaStatus(join(tempDir, "missing.json"), {
        visualEngineEnabled: false,
      }),
      {
        mode: "disabled",
        providerCallsEnabled: false,
        uploadEnabled: false,
        receiptCount24h: 0,
      },
    );
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }

  console.log("public command center visual readiness contract checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
