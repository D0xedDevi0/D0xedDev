import { strict as assert } from "node:assert";
import {
  FALLBACK_TRADING_STATS,
  buildPublicStatusEnvelope,
  isCockpitDataStatus,
  normalizePublicSocialPost,
  normalizePublicSocialProofResponse,
  normalizeSocialFeedResponse,
  normalizeSocialStatusResponse,
  normalizeTokenStatsResponse,
  normalizeTradingStatsResponse,
} from "../app/lib/public-status";

const fixedNow = "2026-05-16T15:10:00.000Z";

const envelope = buildPublicStatusEnvelope("degraded", fixedNow, "syncing");
assert.deepEqual(envelope, {
  status: "degraded",
  updatedAt: fixedNow,
  message: "syncing",
});
assert.equal(isCockpitDataStatus("ready"), true);
assert.equal(isCockpitDataStatus("degraded"), true);
assert.equal(isCockpitDataStatus("syncing"), false);

const normalizedPost = normalizePublicSocialPost({
  id: 123,
  text: "gm base",
  style: "gm",
  topic: null,
  postedAt: "2026-05-16T14:00:00.000Z",
  dryRun: true,
  engagement: { likes: 2, retweets: "bad", replies: 1 },
});
assert.deepEqual(normalizedPost, {
  text: "gm base",
  style: "gm",
  postedAt: "2026-05-16T14:00:00.000Z",
  dryRun: true,
  engagement: { likes: 2, retweets: 0, replies: 1 },
});

const socialStatus = normalizeSocialStatusResponse(
  {
    status: "bad-shape",
    updatedAt: "not-used-when-invalid",
    mode: "invalid-mode",
    lastPost: 123,
    postCount24h: "3",
    mentionCount24h: 2,
    schedulerInterval: Number.NaN,
    twitterConnected: "yes",
  },
  fixedNow,
  "bad upstream",
);
assert.equal(socialStatus.status, "degraded");
assert.equal(socialStatus.updatedAt, fixedNow);
assert.equal(socialStatus.message, "bad upstream");
assert.equal(socialStatus.mode, "offline");
assert.equal(socialStatus.lastPost, null);
assert.equal(socialStatus.postCount24h, 0);
assert.equal(socialStatus.mentionCount24h, 2);
assert.equal(socialStatus.schedulerInterval, 60);
assert.equal(socialStatus.twitterConnected, false);

const socialFeed = normalizeSocialFeedResponse(
  {
    status: "ready",
    updatedAt: fixedNow,
    timestamp: "2026-05-16T15:09:00.000Z",
    posts: [normalizedPost, { text: "second" }],
    stats: {
      totalPosted: 9,
      postingActive: "nope",
      nextPostIn: 15,
      dryRunMode: true,
    },
  },
  fixedNow,
);
assert.equal(socialFeed.status, "ready");
assert.equal(socialFeed.posts.length, 2);
assert.equal(socialFeed.stats.totalPosted, 9);
assert.deepEqual(socialFeed.stats, { totalPosted: 9 });
assert.deepEqual(normalizeSocialFeedResponse({
  status: "ready",
  stats: { postingActive: true, dryRunMode: false, nextPostIn: "5m" },
}, fixedNow).stats, { totalPosted: 0 });

const missingFeed = normalizeSocialFeedResponse(null, fixedNow, "feed missing");
assert.equal(missingFeed.status, "degraded");
assert.equal(missingFeed.posts.length, 0);
assert.equal(missingFeed.message, "feed missing");
assert.equal(missingFeed.updatedAt, fixedNow);

const socialFeedWithArbitraryUpstreamMessage = normalizeSocialFeedResponse(
  { status: "degraded", posts: [], message: "leak /opt/data/.env path" },
  fixedNow,
);
assert.equal(socialFeedWithArbitraryUpstreamMessage.status, "degraded");
assert.equal(socialFeedWithArbitraryUpstreamMessage.message, undefined);

const socialStatusWithArbitraryUpstreamMessage = normalizeSocialStatusResponse(
  { status: "degraded", mode: "offline", message: "raw upstream stack trace" },
  fixedNow,
);
assert.equal(socialStatusWithArbitraryUpstreamMessage.status, "degraded");
assert.equal(socialStatusWithArbitraryUpstreamMessage.message, undefined);

const publicSocialProof = normalizePublicSocialProofResponse(
  {
    status: "ready",
    queue: {
      pending: 3.8,
      mediaReview: 2,
      linkAnalysisRequired: 1,
      humanReview: 5,
      approved: 9,
      blocked: 4,
    },
    visualMedia: {
      mode: "generated",
      providerCallsEnabled: true,
      uploadEnabled: true,
      latestReceiptStatus: "generated",
      receiptCount24h: 2,
      prompt: "raw private prompt",
      assetUrl: "https://private.example/generated.png",
      localPath: "/opt/data/private/generated.png",
    },
    liveWindow: {
      receipts: 6,
      boundedStops: 1,
      latestEvent: "bounded_runtime_reached",
      adminNote: "secret operator note",
    },
  },
  fixedNow,
);
assert.equal(publicSocialProof.status, "ready");
assert.equal(publicSocialProof.lane, "public-social-proof");
assert.deepEqual(publicSocialProof.queue, {
  pending: 3,
  mediaReview: 2,
  linkAnalysisRequired: 1,
  humanReview: 5,
  approved: 9,
  blocked: 4,
  livePostingEnabled: false,
  humanApprovalRequired: true,
});
assert.equal(publicSocialProof.queue.livePostingEnabled, false);
assert.equal(publicSocialProof.queue.humanApprovalRequired, true);
assert.match(
  publicSocialProof.proofCards[0]?.detail ?? "",
  /Human approval required/,
);
assert.match(
  publicSocialProof.proofCards[0]?.detail ?? "",
  /5 human review \/ 1 link gates/,
);
assert.match(
  publicSocialProof.proofCards[0]?.detail ?? "",
  /live posting remains disabled/,
);
assert.equal(publicSocialProof.visualMedia.providerCallsEnabled, false);
assert.equal(publicSocialProof.visualMedia.uploadEnabled, false);
assert.equal(publicSocialProof.visualMedia.latestReceiptStatus, "generated");
assert.equal(
  publicSocialProof.liveWindow.latestEvent,
  "bounded_runtime_reached",
);
assert.deepEqual(
  publicSocialProof.proofCards.map((card) => card.id),
  ["human-review", "media-grounding", "bounded-live", "receipts"],
);
for (const forbidden of [
  "raw private prompt",
  "assetUrl",
  "localPath",
  "private.example",
  "/opt/data/private",
  "adminNote",
  "secret operator note",
]) {
  assert.equal(
    JSON.stringify(publicSocialProof).includes(forbidden),
    false,
    `${forbidden} leaked from public proof`,
  );
}

const publicSocialProofWithUnsafeEvent = normalizePublicSocialProofResponse(
  {
    status: "ready",
    liveWindow: { receipts: 1, boundedStops: 0, latestEvent: "/opt/data/.env" },
  },
  fixedNow,
);
assert.equal(
  publicSocialProofWithUnsafeEvent.liveWindow.latestEvent,
  undefined,
);
assert.equal(publicSocialProofWithUnsafeEvent.proofCards[3]?.value, "syncing");

const tradingStats = normalizeTradingStatsResponse(
  {
    status: "success",
    data: {
      openPositionCount: 4,
      stats: { totalTrades: 11, winRate: 0.45, totalPnlEth: -0.01 },
    },
  },
  fixedNow,
  "x402",
);
assert.equal(tradingStats.status, "ready");
assert.equal(tradingStats.source, "x402");
assert.equal(tradingStats.data.openPositionCount, 4);
assert.equal(tradingStats.data.stats.totalTrades, 11);

const degradedTradingStats = normalizeTradingStatsResponse(
  { status: "success", data: { openPositionCount: "bad" } },
  fixedNow,
  "x402",
  "Trading stats upstream returned an unexpected shape.",
);
assert.equal(degradedTradingStats.status, "degraded");
assert.equal(degradedTradingStats.source, "fallback");
assert.deepEqual(degradedTradingStats.data, FALLBACK_TRADING_STATS);
assert.equal(
  degradedTradingStats.message,
  "Trading stats upstream returned an unexpected shape.",
);

const tokenStats = normalizeTokenStatsResponse(
  {
    status: "ready",
    price: 0.001,
    marketCap: 420000,
    fdv: 1000000,
    volume24h: 12000,
    circulating: "420,000,000",
    totalSupply: "1,000,000,000",
    holders: 8453,
    topHolders: [
      { address: "0x1230000000000000000000000000000000000000", balance: "100", percentage: 1.5 },
      { address: 123, balance: null, percentage: "bad" },
    ],
  },
  fixedNow,
);
assert.equal(tokenStats.status, "ready");
assert.equal(tokenStats.updatedAt, fixedNow);
assert.equal(tokenStats.price, 0.001);
assert.equal(tokenStats.holders, 8453);
assert.deepEqual(tokenStats.topHolders, [
  { address: "0x1230000000000000000000000000000000000000", balance: "100", percentage: 1.5 },
]);

const degradedTokenStats = normalizeTokenStatsResponse(
  { status: "ready", price: "bad" },
  fixedNow,
  "token rpc missing",
);
assert.equal(degradedTokenStats.status, "degraded");
assert.equal(degradedTokenStats.message, "token rpc missing");
assert.equal(degradedTokenStats.price, null);
assert.deepEqual(degradedTokenStats.topHolders, []);

console.log("public cockpit contract checks passed");
