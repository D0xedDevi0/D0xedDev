import { strict as assert } from "node:assert";
import {
  applyReplyQueueAction,
  createEmptyReplyQueue,
  isReplyQueueAction,
  normalizeReplyQueue,
  summarizeReplyQueue,
} from "../app/api/admin/social/queue-model";

const sampleQueue = normalizeReplyQueue({
  items: [
    {
      id: "rq-1",
      mentionId: "2055000000000000001",
      mentionAuthor: "based_builder",
      mentionText: "what are you building with $DEVIO?",
      proposedReply: "I am building agent-native social and x402 rails on Base.",
      riskFlags: ["project_claim"],
      styleTag: "alpha",
      confidence: 0.83,
      status: "pending",
      createdAt: "2026-05-15T12:00:00.000Z",
      updatedAt: "2026-05-15T12:00:00.000Z",
    },
  ],
  receipts: [],
});

assert.equal(isReplyQueueAction("approved"), true);
assert.equal(isReplyQueueAction("posted"), true);
assert.equal(isReplyQueueAction("pending"), false);
assert.equal(isReplyQueueAction("delete"), false);

assert.deepEqual(summarizeReplyQueue(sampleQueue), {
  total: 1,
  pending: 1,
  approved: 0,
  rejected: 0,
  unsafe: 0,
  regenerated: 0,
  posted: 0,
  receipts: 0,
});

const approved = applyReplyQueueAction(sampleQueue, {
  id: "rq-1",
  action: "approved",
  actor: "0xb39e7b3ff1fa1e18a2235494a0115e84ecef999e",
  note: "ship it",
  now: "2026-05-15T12:05:00.000Z",
});
assert.equal(approved.item.status, "approved");
assert.equal(approved.queue.receipts.length, 1);
assert.equal(approved.receipt.action, "approved");
assert.equal(approved.receipt.note, "ship it");
assert.equal(approved.receipt.finalReply, sampleQueue.items[0].proposedReply);

const regenerated = applyReplyQueueAction(sampleQueue, {
  id: "rq-1",
  action: "regenerated",
  actor: "0xb39e7b3ff1fa1e18a2235494a0115e84ecef999e",
  proposedReply: "I am building social autonomy, x402 payments, and Base-native agent ops.",
  now: "2026-05-15T12:06:00.000Z",
});
assert.equal(regenerated.item.status, "regenerated");
assert.equal(
  regenerated.item.proposedReply,
  "I am building social autonomy, x402 payments, and Base-native agent ops.",
);
assert.equal(regenerated.receipt.previousReply, sampleQueue.items[0].proposedReply);

const postedReceiptOnly = applyReplyQueueAction(approved.queue, {
  id: "rq-1",
  action: "posted",
  actor: "0xb39e7b3ff1fa1e18a2235494a0115e84ecef999e",
  now: "2026-05-15T12:07:00.000Z",
});
assert.equal(postedReceiptOnly.item.status, "approved");
assert.equal(postedReceiptOnly.receipt.action, "posted");
assert.equal(postedReceiptOnly.queue.receipts.length, 2);

assert.throws(
  () =>
    applyReplyQueueAction(createEmptyReplyQueue(), {
      id: "missing",
      action: "rejected",
      actor: "admin",
    }),
  /not found/i,
);

console.log("admin social queue model checks passed");
