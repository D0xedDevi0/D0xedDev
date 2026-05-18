import { strict as assert } from "node:assert";

import {
  MEBIBYTE,
  TELEGRAM_BOT_SAFE_UPLOAD_BYTES,
  buildTelegramPreviewCommand,
  formatBytes,
  planTelegramVideoDelivery,
} from "./media-delivery-plan.js";

function test(name: string, fn: () => void): void {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (err) {
    console.error(`not ok - ${name}`);
    throw err;
  }
}

test("under-limit mp4 can be sent directly through Telegram MEDIA delivery", () => {
  const plan = planTelegramVideoDelivery({
    filename: "teaser.mp4",
    fileSizeBytes: 18 * MEBIBYTE,
    durationSeconds: 42,
  });

  assert.equal(plan.canSendOriginalToTelegram, true);
  assert.equal(plan.primaryTelegramAsset.kind, "original");
  assert.equal(
    plan.primaryTelegramAsset.maxBytes,
    TELEGRAM_BOT_SAFE_UPLOAD_BYTES,
  );
  assert.deepEqual(plan.requiredActions, ["send-original"]);
});

test("oversized music video gets a capped Telegram preview and external master recommendation", () => {
  const plan = planTelegramVideoDelivery({
    filename: "d0xeddev-full-mv.mp4",
    fileSizeBytes: 320 * MEBIBYTE,
    durationSeconds: 180,
  });

  assert.equal(plan.canSendOriginalToTelegram, false);
  assert.equal(plan.primaryTelegramAsset.kind, "preview");
  assert.equal(
    plan.primaryTelegramAsset.maxBytes,
    TELEGRAM_BOT_SAFE_UPLOAD_BYTES,
  );
  assert.ok(plan.primaryTelegramAsset.durationSeconds <= 90);
  assert.ok(plan.primaryTelegramAsset.videoBitrateKbps >= 900);
  assert.ok(plan.requiredActions.includes("render-telegram-preview"));
  assert.ok(plan.requiredActions.includes("publish-master-to-cdn-or-youtube"));
  assert.ok(plan.notes.some((note) => note.includes("50 MB")));
});

test("very long assets prefer a highlight preview over unreadable full-length compression", () => {
  const plan = planTelegramVideoDelivery({
    filename: "full-show.mp4",
    fileSizeBytes: 900 * MEBIBYTE,
    durationSeconds: 900,
  });

  assert.equal(plan.canSendOriginalToTelegram, false);
  assert.equal(plan.primaryTelegramAsset.kind, "preview");
  assert.ok(plan.primaryTelegramAsset.durationSeconds <= 90);
  assert.ok(plan.notes.some((note) => note.includes("highlight")));
});

test("preview ffmpeg command uses mobile-safe h264/aac faststart output", () => {
  const command = buildTelegramPreviewCommand({
    inputPath: "/tmp/master video.mp4",
    outputPath: "/tmp/telegram-preview.mp4",
    durationSeconds: 75,
    videoBitrateKbps: 1400,
    audioBitrateKbps: 96,
    height: 720,
  });

  assert.ok(command.includes("ffmpeg"));
  assert.ok(command.includes("'/tmp/master video.mp4'"));
  assert.ok(command.includes("-c:v libx264"));
  assert.ok(command.includes("-c:a aac"));
  assert.ok(command.includes("-movflags +faststart"));
  assert.ok(command.includes("scale=-2:720"));
  assert.ok(command.includes("'/tmp/telegram-preview.mp4'"));
});

test("byte formatting stays human-readable for run reports", () => {
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(2 * MEBIBYTE), "2.0 MiB");
});

console.log("media delivery plan checks passed");
