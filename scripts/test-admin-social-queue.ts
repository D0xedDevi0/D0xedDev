import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import {
  applyReplyQueueAction,
  buildReplyQueueReceiptLedger,
  createEmptyReplyQueue,
  isReplyQueueAction,
  normalizeReplyQueue,
  REPLY_QUEUE_RELATIVE_PATH,
  resolveReplyQueuePath,
  summarizeReplyQueue,
  summarizeReplyQueueReviewPosture,
  getReplyQueueActionPosture,
  summarizeGlobalAlphaScoutQueue,
  getGlobalAlphaQueueInsight,
} from "../app/api/admin/social/queue-model";

assert.equal(
  REPLY_QUEUE_RELATIVE_PATH,
  "skills/social-engine/data/reply-queue.json",
);
assert.equal(
  resolveReplyQueuePath("/repo"),
  "/repo/skills/social-engine/data/reply-queue.json",
);

const sampleQueue = normalizeReplyQueue({
  items: [
    {
      id: "rq-1",
      mentionId: "2055000000000000001",
      mentionAuthor: "based_builder",
      mentionText: "what are you building with $DEVIO?",
      proposedReply:
        "I am building agent-native social and x402 rails on Base.",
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

const mediaQueue = normalizeReplyQueue({
  items: [
    {
      id: "mention-2062000000000000022-media_requires_visual_analysis",
      mentionId: "2062000000000000022",
      mentionAuthor: "based_builder",
      mentionText: "@D0xedDevi0 this GIF is the Base timeline today",
      proposedReply: "Needs visual pass before DEVIO replies.",
      riskFlags: ["media_requires_visual_analysis"],
      styleTag: "media-review",
      confidence: 0,
      status: "pending",
      source: "mention-monitor",
      reviewReason: "media_requires_visual_analysis",
      context:
        "Reply strategy context:\n- media context: 1) animated gif from mention preview available.",
      media: [
        {
          kind: "animated_gif",
          source: "mention",
          tweetId: "2062000000000000022",
          previewImageUrl:
            "https://pbs.twimg.com/tweet_video_thumb/base.gif.jpg",
        },
      ],
      thread: {
        conversationId: "2062000000000000000",
        referencedTweetIds: ["2061999999999999999"],
      },
      createdAt: "2026-06-04T14:01:00.000Z",
      updatedAt: "2026-06-04T14:01:00.000Z",
    },
  ],
  receipts: [],
});
assert.equal(
  mediaQueue.items[0].reviewReason,
  "media_requires_visual_analysis",
);
assert.equal(mediaQueue.items[0].media?.[0]?.kind, "animated_gif");
assert.equal(
  mediaQueue.items[0].media?.[0]?.previewImageUrl,
  "https://pbs.twimg.com/tweet_video_thumb/base.gif.jpg",
);
assert.equal(mediaQueue.items[0].thread?.conversationId, "2062000000000000000");
assert.deepEqual(mediaQueue.items[0].thread?.referencedTweetIds, [
  "2061999999999999999",
]);
assert.match(mediaQueue.items[0].context ?? "", /Reply strategy context/);

const mixedReviewQueue = normalizeReplyQueue({
  items: [
    mediaQueue.items[0],
    {
      ...mediaQueue.items[0],
      id: "mention-2062000000000000023-link_analysis_required",
      mentionId: "2062000000000000023",
      riskFlags: ["link_analysis_required"],
      reviewReason: "link_analysis_required",
      media: [],
    },
    {
      ...mediaQueue.items[0],
      id: "mention-2062000000000000024-human_review",
      mentionId: "2062000000000000024",
      riskFlags: ["trusted_curator_signal"],
      reviewReason: "trusted_curator_signal",
      media: [],
    },
  ],
  receipts: [],
});
assert.deepEqual(summarizeReplyQueueReviewPosture(mixedReviewQueue), {
  mediaReview: 1,
  linkAnalysisRequired: 1,
  humanReview: 1,
});

const globalAlphaQueue = normalizeReplyQueue({
  items: [
    {
      id: "global-alpha-2067000000000000001-quote",
      mentionId: "2067000000000000001",
      mentionAuthor: "QuigleyNFT",
      mentionText: "Base agents are earning reputation receipts today.",
      proposedReply:
        "Draft a D0xedDev quote with builder-first Base context. Human approval required before any public post.",
      riskFlags: [
        "global_alpha_watch",
        "recommended_quote",
        "watchlist curator signal",
      ],
      styleTag: "global-alpha-quote",
      confidence: 0.91,
      status: "pending",
      source: "global-alpha-ingestion",
      reviewReason: "watchlist curator signal",
      context:
        "recommended action: quote\nreason: high-signal Base agent reputation receipt\nqueue mode: read-only recommendation pending human review only; no public X write is performed by ingestion.",
      createdAt: "2026-06-14T02:00:00.000Z",
      updatedAt: "2026-06-14T02:00:00.000Z",
    },
    {
      id: "global-alpha-2067000000000000002-repost",
      mentionId: "2067000000000000002",
      mentionAuthor: "base",
      mentionText: "Onchain builders are shipping.",
      proposedReply:
        "Review trusted signal before reposting. Human approval required before any public amplification.",
      riskFlags: ["global_alpha_watch", "recommended_repost"],
      styleTag: "global-alpha-repost",
      confidence: 0.78,
      status: "approved",
      source: "global-alpha-ingestion",
      reviewReason: "trusted source",
      context:
        "recommended action: repost\nreason: trusted source\nqueue mode: read-only recommendation pending human review only; no public X write is performed by ingestion.",
      createdAt: "2026-06-14T02:01:00.000Z",
      updatedAt: "2026-06-14T02:01:00.000Z",
    },
    sampleQueue.items[0],
  ],
  receipts: [],
});

assert.deepEqual(summarizeGlobalAlphaScoutQueue(globalAlphaQueue), {
  total: 2,
  pending: 1,
  approved: 1,
  recommendedQuote: 1,
  recommendedRepost: 1,
  recommendedReview: 0,
  latestQueuedAt: "2026-06-14T02:01:00.000Z",
  topConfidence: 0.91,
});
assert.deepEqual(getGlobalAlphaQueueInsight(globalAlphaQueue.items[0]), {
  recommendedAction: "quote",
  source: "global-alpha-ingestion",
  confidenceLabel: "91%",
  reason: "high-signal Base agent reputation receipt",
});
assert.equal(getGlobalAlphaQueueInsight(sampleQueue.items[0]), null);

assert.deepEqual(getReplyQueueActionPosture(sampleQueue.items[0]), {
  canPostLive: false,
  label: "Approval required",
  reasons: ["pending_review"],
});
assert.deepEqual(getReplyQueueActionPosture(mediaQueue.items[0]), {
  canPostLive: false,
  label: "Media grounding required",
  reasons: ["media_requires_visual_analysis"],
});
assert.deepEqual(getReplyQueueActionPosture(mixedReviewQueue.items[1]), {
  canPostLive: false,
  label: "Link analysis required",
  reasons: ["link_analysis_required"],
});
assert.deepEqual(
  getReplyQueueActionPosture({
    ...sampleQueue.items[0],
    status: "approved",
    riskFlags: [],
  }),
  {
    canPostLive: true,
    label: "Approved for live-post gate",
    reasons: [],
  },
);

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
  proposedReply:
    "I am building social autonomy, x402 payments, and Base-native agent ops.",
  now: "2026-05-15T12:06:00.000Z",
});
assert.equal(regenerated.item.status, "regenerated");
assert.equal(
  regenerated.item.proposedReply,
  "I am building social autonomy, x402 payments, and Base-native agent ops.",
);
assert.equal(
  regenerated.receipt.previousReply,
  sampleQueue.items[0].proposedReply,
);

const postedReceiptOnly = applyReplyQueueAction(approved.queue, {
  id: "rq-1",
  action: "posted",
  actor: "0xb39e7b3ff1fa1e18a2235494a0115e84ecef999e",
  now: "2026-05-15T12:07:00.000Z",
});
assert.equal(postedReceiptOnly.item.status, "approved");
assert.equal(postedReceiptOnly.receipt.action, "posted");
assert.equal(postedReceiptOnly.queue.receipts.length, 2);

const ledger = buildReplyQueueReceiptLedger(postedReceiptOnly.queue);
assert.deepEqual(ledger.summary, {
  total: 2,
  approved: 1,
  rejected: 0,
  regenerated: 0,
  unsafe: 0,
  posted: 1,
});
assert.deepEqual(ledger.items, [
  {
    id: "rq-1-posted-1778846820000",
    queueItemId: "rq-1",
    action: "posted",
    actorLabel: "0xb39e…999e",
    hasNote: false,
    hasReplyDiff: false,
    createdAt: "2026-05-15T12:07:00.000Z",
    finalReplyPreview:
      "I am building agent-native social and x402 rails on Base.",
  },
  {
    id: "rq-1-approved-1778846700000",
    queueItemId: "rq-1",
    action: "approved",
    actorLabel: "0xb39e…999e",
    hasNote: true,
    hasReplyDiff: false,
    createdAt: "2026-05-15T12:05:00.000Z",
    finalReplyPreview:
      "I am building agent-native social and x402 rails on Base.",
  },
]);

assert.throws(
  () =>
    applyReplyQueueAction(createEmptyReplyQueue(), {
      id: "missing",
      action: "rejected",
      actor: "admin",
    }),
  /not found/i,
);

const queueRouteSource = readFileSync(
  "app/api/admin/social/queue/route.ts",
  "utf-8",
);
assert.match(
  queueRouteSource,
  /actionPosture: getReplyQueueActionPosture\(item\)/,
);
assert.match(
  queueRouteSource,
  /globalAlpha: getGlobalAlphaQueueInsight\(item\)/,
);
assert.match(
  queueRouteSource,
  /globalAlphaSummary: summarizeGlobalAlphaScoutQueue\(queue\)/,
);
assert.match(
  queueRouteSource,
  /receiptLedger: buildReplyQueueReceiptLedger\(queue\)/,
);

const adminSocialPageSource = readFileSync(
  "app/admin/social/page.tsx",
  "utf-8",
);
assert.match(adminSocialPageSource, /fallbackReplyActionPosture/);
assert.match(adminSocialPageSource, /Global Alpha Scout Review/);
assert.match(
  adminSocialPageSource,
  /queue\?\.globalAlphaSummary\?\.recommendedQuote/,
);
assert.match(adminSocialPageSource, /item\.globalAlpha\.recommendedAction/);
assert.match(adminSocialPageSource, /read-only scout recommendation/);
assert.match(adminSocialPageSource, /Reply Receipt Ledger/);
assert.match(
  adminSocialPageSource,
  /queue\?\.receiptLedger\?\.summary\.approved/,
);
assert.match(adminSocialPageSource, /receipt\.actorLabel/);
assert.match(adminSocialPageSource, /receipt\.finalReplyPreview/);
assert.match(adminSocialPageSource, /posture\.label/);
assert.match(adminSocialPageSource, /Live posting requires approved status/);
assert.match(
  adminSocialPageSource,
  /action === "posted" && !posture\.canPostLive/,
);
assert.doesNotMatch(
  adminSocialPageSource,
  /Post Live[\s\S]{0,120}disabled=\{Boolean\(actionLoading\) \|\| !queueSignature\}/,
);

console.log("admin social queue model checks passed");
