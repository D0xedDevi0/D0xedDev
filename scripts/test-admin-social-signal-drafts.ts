import { strict as assert } from "node:assert";
import {
  applySignalDraftAction,
  buildSignalDraftsFromSignals,
  createEmptySignalDraftQueue,
  normalizeSignalDraftQueue,
  summarizeSignalDraftQueue,
  syncSignalDraftQueue,
} from "../app/api/admin/social/signal-draft-model";
import { normalizeTradingSignalIntel } from "../app/lib/public-status";

const rawIntel = normalizeTradingSignalIntel({
  timestamp: "2026-05-15T15:00:00.000Z",
  signals: [
    {
      tokenAddress: "0xTokenBuy000000000000000000000000000000000001",
      poolAddress: "0xPoolBuy000000000000000000000000000000000001",
      initialLiquidityEth: 12.5,
      safetyScore: 91,
      riskProfile: { recommendation: "BUY", flags: [] },
      detectedAt: "2026-05-15T14:55:00.000Z",
      outcome: "BUY",
    },
    {
      tokenAddress: "0xTokenBlock0000000000000000000000000000000001",
      poolAddress: "0xPoolBlock0000000000000000000000000000000001",
      initialLiquidityEth: 0.08,
      safetyScore: 18,
      riskProfile: {
        recommendation: "BLOCK",
        flags: [{ description: "low liquidity", detected: true }],
      },
      detectedAt: "2026-05-15T14:50:00.000Z",
      outcome: "BLOCK",
    },
  ],
});

const drafts = buildSignalDraftsFromSignals(rawIntel.signals, {
  now: "2026-05-15T15:01:00.000Z",
});

assert.equal(drafts.length, 2);
const blockedDraft = drafts.find((draft) => draft.safetyDecision === "block");
const spotlightDraft = drafts.find((draft) => draft.safetyDecision === "spotlight");
assert.ok(blockedDraft);
assert.ok(spotlightDraft);
assert.equal(spotlightDraft.status, "pending");
assert.equal(spotlightDraft.source, "trading-signal");
assert.equal(spotlightDraft.platform, "x");
assert.equal(spotlightDraft.draftText.length <= 280, true);
assert.equal(spotlightDraft.draftText.includes("NFA"), true);
assert.equal(spotlightDraft.draftText.includes("paper"), true);
assert.equal(blockedDraft.riskFlags.includes("low liquidity"), true);
assert.equal(blockedDraft.safetyDecision, "block");
assert.equal(blockedDraft.draftText.toLowerCase().includes("blocked"), true);

const synced = syncSignalDraftQueue(createEmptySignalDraftQueue(), rawIntel.signals, {
  now: "2026-05-15T15:02:00.000Z",
});
assert.equal(synced.items.length, 2);
assert.deepEqual(summarizeSignalDraftQueue(synced), {
  total: 2,
  pending: 2,
  approved: 0,
  rejected: 0,
  unsafe: 0,
  receipts: 0,
});

const resynced = syncSignalDraftQueue(synced, rawIntel.signals, {
  now: "2026-05-15T15:03:00.000Z",
});
assert.equal(resynced.items.length, 2, "sync should be idempotent by signal id");

const approved = applySignalDraftAction(synced, {
  id: synced.items[0].id,
  action: "approved",
  actor: "0xb39e7b3ff1fa1e18a2235494a0115e84ecef999e",
  note: "public-safe paper signal",
  editedText: "Base scanner saw a clean paper signal. Guardrails first, NFA. 🟦",
  now: "2026-05-15T15:04:00.000Z",
});
assert.equal(approved.item.status, "approved");
assert.equal(approved.item.draftText, "Base scanner saw a clean paper signal. Guardrails first, NFA. 🟦");
assert.equal(approved.receipt.action, "approved");
assert.equal(approved.receipt.previousText, synced.items[0].draftText);
assert.equal(approved.receipt.finalText, approved.item.draftText);
assert.equal(approved.queue.receipts.length, 1);

assert.throws(
  () =>
    applySignalDraftAction(synced, {
      id: synced.items[0].id,
      action: "approved",
      actor: "admin",
      editedText: "x".repeat(281),
    }),
  /280 chars/i,
);

assert.deepEqual(normalizeSignalDraftQueue({ items: "bad", receipts: [{}] }), {
  items: [],
  receipts: [],
});

console.log("admin social signal draft checks passed");
