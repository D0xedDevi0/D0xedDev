import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import {
  appendLivePostAuditReceipt,
  normalizeLivePostAuditLog,
} from "../app/api/admin/social/live-post-audit";

async function main() {
  const normalized = normalizeLivePostAuditLog({
    receipts: [
      {
        id: "rq-1-posted-123",
        queueItemId: "rq-1",
        mentionId: "2055000000000000001",
        platform: "x",
        platformPostId: "2055000000000000002",
        text: "Based reply shipped.",
        actor: "0xb39e7b3ff1fa1e18a2235494a0115e84ecef999e",
        dryRun: false,
        createdAt: "2026-05-15T12:07:00.000Z",
      },
      { nope: true },
    ],
  });

  assert.equal(normalized.receipts.length, 1);
  assert.equal(normalized.receipts[0].platform, "x");
  assert.equal(normalized.receipts[0].dryRun, false);

  const tempPath = `/tmp/d0xed-live-post-audit-${process.pid}.json`;
  await appendLivePostAuditReceipt(tempPath, normalized.receipts[0]);
  const written = normalizeLivePostAuditLog(JSON.parse(await readFile(tempPath, "utf-8")));
  assert.equal(written.receipts.length, 1);
  assert.equal(written.receipts[0].platformPostId, "2055000000000000002");

  console.log("admin social live post audit checks passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
