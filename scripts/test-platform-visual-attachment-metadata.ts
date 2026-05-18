import { strict as assert } from "node:assert";

import {
  buildPlatformAttachmentMetadata,
  buildPlatformPostOptions,
  type VisualMediaAttachmentInput,
} from "../skills/social-engine/scripts/platform-router";

async function test(name: string, fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn();
    console.log(`ok - ${name}`);
  } catch (err) {
    console.error(`not ok - ${name}`);
    throw err;
  }
}

const generatedReceipt: VisualMediaAttachmentInput = {
  id: "vma-generated",
  provider: "fal-ai",
  status: "generated",
  assetUrl: "https://cdn.example/d0xed-card.png",
  localPath: "/tmp/d0xed-card.png",
  platform: "twitter",
  aspectRatio: "landscape",
  width: 1344,
  height: 768,
};

async function main() {
  await test("generated receipt builds review-only attachment metadata", () => {
    const metadata = buildPlatformAttachmentMetadata(generatedReceipt);

    assert.equal(metadata.ready, true);
    assert.equal(metadata.receiptId, "vma-generated");
    assert.equal(metadata.provider, "fal-ai");
    assert.equal(metadata.status, "generated");
    assert.equal(metadata.assetUrl, "https://cdn.example/d0xed-card.png");
    assert.equal(metadata.localPath, "/tmp/d0xed-card.png");
    assert.equal(metadata.platform, "twitter");
    assert.equal(metadata.aspectRatio, "landscape");
    assert.equal(metadata.width, 1344);
    assert.equal(metadata.height, 768);
    assert.equal(metadata.uploadEnabled, false);
    assert.match(metadata.reason ?? "", /upload disabled|review/i);
  });

  await test("planned receipt is not ready for upload", () => {
    const metadata = buildPlatformAttachmentMetadata({
      ...generatedReceipt,
      status: "planned",
      assetUrl: undefined,
      localPath: undefined,
      reason: "dry-run prompt only",
    });

    assert.equal(metadata.ready, false);
    assert.equal(metadata.status, "planned");
    assert.equal(metadata.uploadEnabled, false);
    assert.match(metadata.reason ?? "", /planned|dry-run/i);
  });

  await test("generated receipt without asset path is not ready", () => {
    const metadata = buildPlatformAttachmentMetadata({
      ...generatedReceipt,
      assetUrl: undefined,
      localPath: undefined,
    });

    assert.equal(metadata.ready, false);
    assert.match(metadata.reason ?? "", /asset/i);
  });

  await test("platform post options preserve attachment metadata but no media ids", () => {
    const options = buildPlatformPostOptions({
      farcasterChannelId: "base",
      moltbookTags: ["base", "devio"],
      visualMediaReceipt: generatedReceipt,
    });

    assert.equal(options.farcasterChannelId, "base");
    assert.deepEqual(options.moltbookTags, ["base", "devio"]);
    assert.equal(options.visualMediaAttachment?.receiptId, "vma-generated");
    assert.equal(options.visualMediaAttachment?.ready, true);
    assert.equal(options.visualMediaAttachment?.uploadEnabled, false);
    assert.deepEqual(options.mediaIds, undefined);
  });

  await test("platform post options omit attachment when no receipt is present", () => {
    const options = buildPlatformPostOptions({});
    assert.equal(options.visualMediaAttachment, undefined);
    assert.equal(options.mediaIds, undefined);
  });

  console.log("platform visual attachment metadata checks passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
