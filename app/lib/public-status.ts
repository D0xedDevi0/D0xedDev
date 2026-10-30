import { clamp } from "./clamp";

export type CockpitDataStatus = "ready" | "degraded";

export type SocialEngineMode = "active" | "dry-run" | "offline";

export type PublicVisualMediaMode =
  | "disabled"
  | "planned"
  | "ready"
  | "generated"
  | "degraded";

export interface PublicStatusEnvelope {
  status: CockpitDataStatus;
  updatedAt: string;
  message?: string;
}

export function isCockpitDataStatus(
  value: unknown,
): value is CockpitDataStatus {
  return value === "ready" || value === "degraded";
}

export function buildPublicStatusEnvelope(
  status: CockpitDataStatus,
  updatedAt: string,
  message?: string,
): PublicStatusEnvelope {
  return {
    status,
    updatedAt,
    ...(typeof message === "string" && message.trim()
      ? { message: message.trim() }
      : {}),
  };
}

export interface TokenHolderSummary {
  address: string;
  balance: string;
  percentage: number;
}

export interface TokenStatsResponse extends PublicStatusEnvelope {
  price: number | null;
  marketCap: number | null;
  fdv: number | null;
  volume24h: number | null;
  circulating: string | null;
  totalSupply: string | null;
  holders: number | null;
  topHolders: TokenHolderSummary[];
}

export interface SocialStatusResponse extends PublicStatusEnvelope {
  mode: SocialEngineMode;
  lastPost: string | null;
  postCount24h: number;
  mentionCount24h: number;
  schedulerInterval: number;
  twitterConnected: boolean;
  visualMedia: PublicVisualMediaStatus;
  mediaReview: PublicMediaReviewStatus;
}

export interface PublicMediaReviewStatus {
  pending: number;
  analyzed: number;
  escalated: number;
  processed: number;
  latestQueuedAt: string | null;
}

export interface PublicVisualMediaStatus {
  mode: PublicVisualMediaMode;
  providerCallsEnabled: false;
  uploadEnabled: false;
  latestReceiptStatus?: string;
  receiptCount24h?: number;
}

export interface PublicVisualMediaStatusOptions {
  now?: string | Date;
  visualEngineEnabled?: boolean;
}

interface PublicVisualMediaAssetReceiptSummary {
  status?: string;
  createdAt?: string;
}

export interface PublicSocialPost {
  id?: string;
  text?: string;
  style?: string;
  topic?: string;
  postedAt?: string;
  dryRun?: boolean;
  engagement?: { likes: number; retweets: number; replies: number };
}

export interface SocialFeedStats {
  totalPosted: number;
  postingActive: boolean;
  nextPostIn: string;
  dryRunMode: boolean;
}

export interface SocialFeedResponse extends PublicStatusEnvelope {
  timestamp: string;
  posts: PublicSocialPost[];
  stats: SocialFeedStats;
}

export interface PublicSocialProofQueueSummary {
  pending: number;
  mediaReview: number;
  linkAnalysisRequired: number;
  humanReview: number;
  approved: number;
  blocked: number;
  livePostingEnabled: false;
  humanApprovalRequired: true;
}

export interface PublicSocialProofLiveWindowSummary {
  receipts: number;
  boundedStops: number;
  latestEvent?: string;
}

export interface PublicSocialProofResponse extends PublicStatusEnvelope {
  lane: "public-social-proof";
  proofCards: Array<{
    id: "human-review" | "media-grounding" | "bounded-live" | "receipts";
    label: string;
    value: string;
    detail: string;
  }>;
  queue: PublicSocialProofQueueSummary;
  visualMedia: PublicVisualMediaStatus;
  liveWindow: PublicSocialProofLiveWindowSummary;
}

export interface TradingStatsSummary {
  totalTrades: number;
  winRate: number;
  totalPnlEth: number;
}

export interface TradingStatsData {
  openPositionCount: number;
  stats: TradingStatsSummary;
}

export interface TradingStatsResponse extends PublicStatusEnvelope {
  data: TradingStatsData;
  source: "x402" | "fallback";
}

export type TradingSignalOutcome = "BUY" | "CAUTION" | "BLOCK" | "AVOID";

export interface PublicTradingSignal {
  id: string;
  pair: string;
  tokenAddress: string;
  poolAddress: string;
  thesis: string;
  outcome: TradingSignalOutcome;
  riskScore: number;
  safetyScore: number;
  liquidityEth: number;
  ageMinutes: number | null;
  contractFlags: string[];
  detectedAt: string;
}

export interface TradingSignalSummary {
  total: number;
  buy: number;
  caution: number;
  block: number;
  averageSafetyScore: number;
  invalidatedSignals: number;
}

export interface TradingSignalSafetyRail {
  maxLossEth: number;
  maxSlippageBps: number;
  maxOpenPositions: number;
  killSwitchEnabled: boolean;
  liveExecutionEnabled: boolean;
}

export interface TradingSignalPerformance {
  paperPnlEth: number;
  winRate: number;
  invalidatedSignals: number;
  lessons: string[];
}

export interface TradingSignalIntelData {
  timestamp: string;
  mode: "paper" | "live-disabled";
  signals: PublicTradingSignal[];
  summary: TradingSignalSummary;
  safety: TradingSignalSafetyRail;
  performance: TradingSignalPerformance;
}

export interface TradingSignalsResponse extends PublicStatusEnvelope {
  data: TradingSignalIntelData;
  source: "local" | "fallback";
}

export const FALLBACK_TRADING_STATS: TradingStatsData = {
  openPositionCount: 0,
  stats: { totalTrades: 0, winRate: 0, totalPnlEth: 0 },
};

export const FALLBACK_TRADING_SIGNAL_INTEL: TradingSignalIntelData = {
  timestamp: new Date(0).toISOString(),
  mode: "paper",
  signals: [
    {
      id: "fallback-signal-base-safety",
      pair: "WETH/USDC",
      tokenAddress: "0x0000000000000000000000000000000000000000",
      poolAddress: "0x0000000000000000000000000000000000000000",
      thesis:
        "Paper-mode scanner lane is ready; live execution remains disabled until audited guardrails and admin approval are green.",
      outcome: "CAUTION",
      riskScore: 55,
      safetyScore: 45,
      liquidityEth: 0,
      ageMinutes: null,
      contractFlags: ["fallback-data", "paper-mode-only"],
      detectedAt: new Date(0).toISOString(),
    },
  ],
  summary: {
    total: 1,
    buy: 0,
    caution: 1,
    block: 0,
    averageSafetyScore: 45,
    invalidatedSignals: 0,
  },
  safety: {
    maxLossEth: 0.05,
    maxSlippageBps: 500,
    maxOpenPositions: 3,
    killSwitchEnabled: true,
    liveExecutionEnabled: false,
  },
  performance: {
    paperPnlEth: 0,
    winRate: 0,
    invalidatedSignals: 0,
    lessons: [
      "Paper mode is the safe default until Cody/Scott approve live execution.",
      "Low-liquidity or high-risk contract flags stay blocked instead of hidden.",
      "Premium x402 unlocks deeper raw scanner receipts while public cockpit shows safe summaries.",
    ],
  },
};

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export async function buildPublicVisualMediaStatus(
  receiptsPath: string,
  options: PublicVisualMediaStatusOptions = {},
): Promise<PublicVisualMediaStatus> {
  const { readFile } = await import("node:fs/promises");
  try {
    const parsed = JSON.parse(await readFile(receiptsPath, "utf-8"));
    const receipts = normalizePublicVisualMediaReceiptSummaries(parsed);
    const latest = receipts[0];
    const receiptCount24h = countReceiptsInLastDay(
      receipts,
      options.now ?? new Date(),
    );
    return normalizePublicVisualMediaStatus({
      mode: latest
        ? publicVisualMediaModeFromReceiptStatus(latest.status)
        : options.visualEngineEnabled
          ? "ready"
          : "disabled",
      latestReceiptStatus: latest?.status,
      receiptCount24h,
    });
  } catch {
    return normalizePublicVisualMediaStatus({
      mode: options.visualEngineEnabled ? "ready" : "disabled",
      receiptCount24h: 0,
    });
  }
}

function tokenMetric(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function tokenCount(value: unknown): number | null {
  const metric = tokenMetric(value);
  return metric !== null && Number.isSafeInteger(metric) ? metric : null;
}

function tokenSupply(value: unknown): string | null {
  return typeof value === "string" && /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value) ? value : null;
}

export function normalizeTokenStatsResponse(
  value: unknown,
  updatedAt = new Date().toISOString(),
  degradedMessage?: string,
): TokenStatsResponse {
  const source = isObject(value) ? value : {};
  const hasCoreShape = hasTokenStatsShape(source);
  const hasMarketShape = hasTokenMarketShape(source);
  const status: CockpitDataStatus = degradedMessage
    ? "degraded"
    : isCockpitDataStatus(source.status) && (hasCoreShape || hasMarketShape)
      ? source.status
      : "degraded";

  return {
    ...buildPublicStatusEnvelope(
      status,
      updatedAt,
      degradedMessage ?? stringOrUndefined(source.message),
    ),
    price: tokenMetric(source.price),
    marketCap: tokenMetric(source.marketCap),
    fdv: tokenMetric(source.fdv),
    volume24h: tokenMetric(source.volume24h),
    circulating: tokenSupply(source.circulating),
    totalSupply: tokenSupply(source.totalSupply),
    holders: tokenCount(source.holders),
    topHolders: normalizeTokenHolders(source.topHolders),
  };
}

export function normalizePublicSocialPost(value: unknown): PublicSocialPost {
  if (!isObject(value)) return {};

  const engagement = isObject(value.engagement)
    ? {
        likes: asNumber(value.engagement.likes),
        retweets: asNumber(value.engagement.retweets),
        replies: asNumber(value.engagement.replies),
      }
    : undefined;

  return {
    ...(typeof value.id === "string" ? { id: value.id } : {}),
    ...(typeof value.text === "string" ? { text: value.text } : {}),
    ...(typeof value.style === "string" ? { style: value.style } : {}),
    ...(typeof value.topic === "string" ? { topic: value.topic } : {}),
    ...(typeof value.postedAt === "string" ? { postedAt: value.postedAt } : {}),
    ...(typeof value.dryRun === "boolean" ? { dryRun: value.dryRun } : {}),
    ...(engagement ? { engagement } : {}),
  };
}

export function normalizeSocialStatusResponse(
  value: unknown,
  updatedAt = new Date().toISOString(),
  degradedMessage?: string,
): SocialStatusResponse {
  const source = isObject(value) ? value : {};
  const sourceStatus = isCockpitDataStatus(source.status)
    ? source.status
    : "degraded";
  const status: CockpitDataStatus = degradedMessage ? "degraded" : sourceStatus;
  const mode = normalizeSocialEngineMode(source.mode);

  return {
    ...buildPublicStatusEnvelope(status, updatedAt, degradedMessage),
    mode,
    lastPost: typeof source.lastPost === "string" ? source.lastPost : null,
    postCount24h: asNumber(source.postCount24h),
    mentionCount24h: asNumber(source.mentionCount24h),
    schedulerInterval: asPositiveNumber(source.schedulerInterval, 60),
    twitterConnected:
      typeof source.twitterConnected === "boolean"
        ? source.twitterConnected
        : false,
    visualMedia: normalizePublicVisualMediaStatus(source.visualMedia),
    mediaReview: normalizePublicMediaReviewStatus(source.mediaReview),
  };
}

export function normalizePublicMediaReviewStatus(
  value: unknown,
): PublicMediaReviewStatus {
  const source = isObject(value) ? value : {};
  const latestQueuedAt =
    typeof source.latestQueuedAt === "string" && source.latestQueuedAt.trim()
      ? source.latestQueuedAt.trim()
      : null;

  return {
    pending: asNumber(source.pending),
    analyzed: asNumber(source.analyzed),
    escalated: asNumber(source.escalated),
    processed: asNumber(source.processed),
    latestQueuedAt,
  };
}

export function summarizePublicMediaReviewQueue(
  value: unknown,
): PublicMediaReviewStatus {
  const entries = Array.isArray(value)
    ? value
    : isObject(value) && Array.isArray(value.items)
      ? value.items
      : [];

  let pending = 0;
  let analyzed = 0;
  let escalated = 0;
  let latestQueuedAt: string | null = null;
  let latestQueuedMs = Number.NEGATIVE_INFINITY;

  for (const entry of entries) {
    if (!isObject(entry)) continue;

    if (entry.status === "pending") pending++;
    if (entry.status === "analyzed") analyzed++;
    if (entry.status === "escalated") escalated++;

    if (typeof entry.queuedAt === "string") {
      const queuedMs = Date.parse(entry.queuedAt);
      if (Number.isFinite(queuedMs) && queuedMs > latestQueuedMs) {
        latestQueuedMs = queuedMs;
        latestQueuedAt = entry.queuedAt;
      }
    }
  }

  return {
    pending,
    analyzed,
    escalated,
    processed: analyzed + escalated,
    latestQueuedAt,
  };
}

export function normalizeSocialFeedResponse(
  value: unknown,
  updatedAt = new Date().toISOString(),
  degradedMessage?: string,
): SocialFeedResponse {
  const source = isObject(value) ? value : {};
  const sourceStatus = isCockpitDataStatus(source.status)
    ? source.status
    : "degraded";
  const status: CockpitDataStatus = degradedMessage ? "degraded" : sourceStatus;
  const posts = Array.isArray(source.posts)
    ? source.posts.map(normalizePublicSocialPost)
    : [];
  const stats = isObject(source.stats) ? source.stats : {};

  return {
    ...buildPublicStatusEnvelope(status, updatedAt, degradedMessage),
    timestamp:
      typeof source.timestamp === "string" ? source.timestamp : updatedAt,
    posts,
    stats: {
      totalPosted: asNumber(stats.totalPosted, posts.length),
      postingActive:
        typeof stats.postingActive === "boolean" ? stats.postingActive : false,
      nextPostIn:
        typeof stats.nextPostIn === "string" ? stats.nextPostIn : "syncing",
      dryRunMode:
        typeof stats.dryRunMode === "boolean" ? stats.dryRunMode : true,
    },
  };
}

export function normalizePublicSocialProofResponse(
  value: unknown,
  updatedAt = new Date().toISOString(),
  degradedMessage?: string,
): PublicSocialProofResponse {
  const source = isObject(value) ? value : {};
  const sourceStatus = isCockpitDataStatus(source.status)
    ? source.status
    : "degraded";
  const status: CockpitDataStatus = degradedMessage ? "degraded" : sourceStatus;
  const queue = normalizePublicSocialProofQueue(source.queue);
  const liveWindow = normalizePublicSocialProofLiveWindow(source.liveWindow);
  const visualMedia = normalizePublicVisualMediaStatus(source.visualMedia);

  return {
    ...buildPublicStatusEnvelope(status, updatedAt, degradedMessage),
    lane: "public-social-proof",
    proofCards: buildPublicSocialProofCards(queue, visualMedia, liveWindow),
    queue,
    visualMedia,
    liveWindow,
  };
}

function normalizePublicSocialProofQueue(
  value: unknown,
): PublicSocialProofQueueSummary {
  const source = isObject(value) ? value : {};
  return {
    pending: Math.max(0, Math.floor(asNumber(source.pending))),
    mediaReview: Math.max(0, Math.floor(asNumber(source.mediaReview))),
    linkAnalysisRequired: Math.max(
      0,
      Math.floor(asNumber(source.linkAnalysisRequired)),
    ),
    humanReview: Math.max(0, Math.floor(asNumber(source.humanReview))),
    approved: Math.max(0, Math.floor(asNumber(source.approved))),
    blocked: Math.max(0, Math.floor(asNumber(source.blocked))),
    livePostingEnabled: false,
    humanApprovalRequired: true,
  };
}

function normalizePublicSocialProofLiveWindow(
  value: unknown,
): PublicSocialProofLiveWindowSummary {
  const source = isObject(value) ? value : {};
  const latestEvent = publicSafeProofLabel(source.latestEvent);
  return {
    receipts: Math.max(0, Math.floor(asNumber(source.receipts))),
    boundedStops: Math.max(0, Math.floor(asNumber(source.boundedStops))),
    ...(latestEvent ? { latestEvent } : {}),
  };
}

function buildPublicSocialProofCards(
  queue: PublicSocialProofQueueSummary,
  visualMedia: PublicVisualMediaStatus,
  liveWindow: PublicSocialProofLiveWindowSummary,
): PublicSocialProofResponse["proofCards"] {
  return [
    {
      id: "human-review",
      label: "Human review queue",
      value: `${queue.pending} pending`,
      detail: `${queue.humanReview} human review / ${queue.linkAnalysisRequired} link gates / ${queue.approved} approved / ${queue.blocked} blocked. Human approval required; live posting remains disabled on public proof.`,
    },
    {
      id: "media-grounding",
      label: "Media grounding",
      value: `${queue.mediaReview} awaiting vision`,
      detail: `Visual mode: ${visualMedia.mode}; provider calls and uploads stay disabled on the public API.`,
    },
    {
      id: "bounded-live",
      label: "Bounded live windows",
      value: `${liveWindow.receipts} receipts`,
      detail: `${liveWindow.boundedStops} self-stop receipt${liveWindow.boundedStops === 1 ? "" : "s"} recorded before longer autonomy lanes.`,
    },
    {
      id: "receipts",
      label: "Receipts over promises",
      value: liveWindow.latestEvent ?? "syncing",
      detail:
        "Public proof shows counts and safety posture, never prompts, asset URLs, local paths, or admin secrets.",
    },
  ];
}

function publicSafeProofLabel(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return /^[a-z0-9_.:-]{1,48}$/i.test(trimmed) ? trimmed : undefined;
}

export function hasTradingStatsDataShape(value: unknown): boolean {
  if (!isObject(value)) return false;
  if (typeof value.openPositionCount !== "number") return false;
  if (!isObject(value.stats)) return false;

  return (
    typeof value.stats.totalTrades === "number" &&
    typeof value.stats.winRate === "number" &&
    typeof value.stats.totalPnlEth === "number"
  );
}

export function normalizeTradingStatsData(value: unknown): TradingStatsData {
  if (!isObject(value)) return FALLBACK_TRADING_STATS;

  const stats = isObject(value.stats) ? value.stats : {};
  return {
    openPositionCount: asNumber(
      value.openPositionCount,
      FALLBACK_TRADING_STATS.openPositionCount,
    ),
    stats: {
      totalTrades: asNumber(
        stats.totalTrades,
        FALLBACK_TRADING_STATS.stats.totalTrades,
      ),
      winRate: asNumber(stats.winRate, FALLBACK_TRADING_STATS.stats.winRate),
      totalPnlEth: asNumber(
        stats.totalPnlEth,
        FALLBACK_TRADING_STATS.stats.totalPnlEth,
      ),
    },
  };
}

export function normalizeTradingStatsResponse(
  value: unknown,
  updatedAt = new Date().toISOString(),
  source: "x402" | "fallback" = "fallback",
  degradedMessage?: string,
): TradingStatsResponse {
  const payload = isObject(value) ? value : {};
  const rawData = payload.data;
  const hasValidData = hasTradingStatsDataShape(rawData);
  const upstreamReady =
    (payload.status === "success" || payload.status === "ready") &&
    hasValidData;
  const status: CockpitDataStatus = degradedMessage
    ? "degraded"
    : upstreamReady
      ? "ready"
      : "degraded";

  return {
    ...buildPublicStatusEnvelope(
      status,
      updatedAt,
      degradedMessage ??
        (status === "degraded"
          ? stringOrUndefined(payload.message)
          : undefined),
    ),
    data: hasValidData
      ? normalizeTradingStatsData(rawData)
      : FALLBACK_TRADING_STATS,
    source: hasValidData && source === "x402" ? "x402" : "fallback",
  };
}

export function normalizeTradingSignal(value: unknown): PublicTradingSignal {
  const fallback = FALLBACK_TRADING_SIGNAL_INTEL.signals[0];
  if (!isObject(value)) return fallback;

  const tokenAddress = stringOr(value.tokenAddress, fallback.tokenAddress);
  const poolAddress = stringOr(value.poolAddress, fallback.poolAddress);
  const safetyScore = clamp(
    asNumber(value.safetyScore, fallback.safetyScore),
    0,
    100,
  );
  const outcome = normalizeSignalOutcome(value.outcome, value.riskProfile);
  const liquidityEth = asNumber(value.initialLiquidityEth, 0);
  const detectedAt = stringOr(value.detectedAt, fallback.detectedAt);
  const contractFlags = normalizeContractFlags(value.riskProfile);
  const riskScore = Math.round(100 - safetyScore);

  return {
    id: `${tokenAddress.slice(0, 10)}-${poolAddress.slice(0, 10)}-${Date.parse(detectedAt) || 0}`,
    pair: "WETH/USDC",
    tokenAddress,
    poolAddress,
    thesis: buildSignalThesis(
      outcome,
      safetyScore,
      liquidityEth,
      contractFlags,
    ),
    outcome,
    riskScore,
    safetyScore,
    liquidityEth,
    ageMinutes: ageMinutesFromIso(detectedAt),
    contractFlags,
    detectedAt,
  };
}

export function summarizeTradingSignals(
  signals: PublicTradingSignal[],
): TradingSignalSummary {
  const total = signals.length;
  const buy = signals.filter((signal) => signal.outcome === "BUY").length;
  const caution = signals.filter(
    (signal) => signal.outcome === "CAUTION",
  ).length;
  const block = signals.filter(
    (signal) => signal.outcome === "BLOCK" || signal.outcome === "AVOID",
  ).length;
  const averageSafetyScore = total
    ? Math.round(
        signals.reduce((sum, signal) => sum + signal.safetyScore, 0) / total,
      )
    : 0;

  return {
    total,
    buy,
    caution,
    block,
    averageSafetyScore,
    invalidatedSignals: block,
  };
}

export function normalizeTradingSignalIntel(
  value: unknown,
): TradingSignalIntelData {
  if (!isObject(value)) return FALLBACK_TRADING_SIGNAL_INTEL;

  const signals = Array.isArray(value.signals)
    ? value.signals.map(normalizeTradingSignal).slice(-10).reverse()
    : FALLBACK_TRADING_SIGNAL_INTEL.signals;
  const summary = summarizeTradingSignals(signals);

  return {
    timestamp: stringOr(value.timestamp, new Date().toISOString()),
    mode: "paper",
    signals,
    summary,
    safety: {
      maxLossEth: asNumber(
        value.maxLossEth,
        FALLBACK_TRADING_SIGNAL_INTEL.safety.maxLossEth,
      ),
      maxSlippageBps: asNumber(
        value.maxSlippageBps,
        FALLBACK_TRADING_SIGNAL_INTEL.safety.maxSlippageBps,
      ),
      maxOpenPositions: asNumber(
        value.maxOpenPositions,
        FALLBACK_TRADING_SIGNAL_INTEL.safety.maxOpenPositions,
      ),
      killSwitchEnabled: true,
      liveExecutionEnabled: false,
    },
    performance: {
      paperPnlEth: asNumber(value.paperPnlEth, 0),
      winRate: asNumber(value.winRate, 0),
      invalidatedSignals: summary.invalidatedSignals,
      lessons: buildTradingLessons(summary),
    },
  };
}

export function hasTradingSignalIntelShape(value: unknown): boolean {
  if (!isObject(value)) return false;
  return (
    typeof value.timestamp === "string" &&
    Array.isArray(value.signals) &&
    isObject(value.summary) &&
    isObject(value.safety) &&
    isObject(value.performance)
  );
}

function hasTokenStatsShape(
  value: Record<string, unknown>,
): value is Record<string, unknown> & Omit<TokenStatsResponse, "message"> {
  return (
    isCockpitDataStatus(value.status) &&
    tokenMetric(value.price) !== null &&
    tokenMetric(value.marketCap) !== null &&
    tokenMetric(value.fdv) !== null &&
    tokenMetric(value.volume24h) !== null &&
    tokenSupply(value.circulating) !== null &&
    tokenSupply(value.totalSupply) !== null &&
    tokenCount(value.holders) !== null &&
    Array.isArray(value.topHolders)
  );
}

function hasTokenMarketShape(value: Record<string, unknown>): boolean {
  // A live market feed only needs a real price and volume. Holder counts and
  // on-chain supply are often simply not available from a market-data provider;
  // that gap is disclosed in `message` and rendered as an em dash, so it must not
  // mark the whole site as degraded.
  return (
    isCockpitDataStatus(value.status) &&
    tokenMetric(value.price) !== null &&
    tokenMetric(value.volume24h) !== null &&
    Array.isArray(value.topHolders)
  );
}

function normalizeTokenHolders(value: unknown): TokenHolderSummary[] {
  if (!Array.isArray(value)) return [];

  const holders = value.filter(isTokenHolderSummary).map((holder) => ({
    address: holder.address,
    balance: holder.balance,
    percentage: holder.percentage,
  }));

  return holders;
}

function isTokenHolderSummary(value: unknown): value is TokenHolderSummary {
  return (
    isObject(value) &&
    typeof value.address === "string" &&
    /^0x[0-9a-fA-F]{40}$/.test(value.address) &&
    tokenSupply(value.balance) !== null &&
    typeof value.percentage === "number" &&
    Number.isFinite(value.percentage) && value.percentage >= 0 && value.percentage <= 100
  );
}

function normalizeSocialEngineMode(value: unknown): SocialEngineMode {
  return value === "active" || value === "dry-run" || value === "offline"
    ? value
    : "offline";
}

export function normalizePublicVisualMediaStatus(
  value: unknown,
): PublicVisualMediaStatus {
  const source = isObject(value) ? value : {};
  return {
    mode: normalizePublicVisualMediaMode(source.mode),
    providerCallsEnabled: false,
    uploadEnabled: false,
    ...(publicVisualMediaReceiptStatusOrUndefined(source.latestReceiptStatus)
      ? {
          latestReceiptStatus: publicVisualMediaReceiptStatusOrUndefined(
            source.latestReceiptStatus,
          ),
        }
      : {}),
    ...(typeof source.receiptCount24h === "number" &&
    Number.isFinite(source.receiptCount24h) &&
    source.receiptCount24h >= 0
      ? { receiptCount24h: Math.floor(source.receiptCount24h) }
      : {}),
  };
}

function normalizePublicVisualMediaMode(value: unknown): PublicVisualMediaMode {
  return value === "disabled" ||
    value === "planned" ||
    value === "ready" ||
    value === "generated" ||
    value === "degraded"
    ? value
    : "disabled";
}

function publicVisualMediaModeFromReceiptStatus(
  value: unknown,
): PublicVisualMediaMode {
  if (value === "generated") return "generated";
  if (value === "planned") return "planned";
  if (value === "blocked" || value === "failed" || value === "skipped") {
    return "degraded";
  }
  return "degraded";
}

function normalizePublicVisualMediaReceiptSummaries(
  value: unknown,
): PublicVisualMediaAssetReceiptSummary[] {
  if (!isObject(value) || !Array.isArray(value.receipts)) return [];
  return value.receipts
    .filter(isObject)
    .map((receipt) => ({
      status: publicVisualMediaReceiptStatusOrUndefined(receipt.status),
      createdAt: stringOrUndefined(receipt.createdAt),
    }))
    .filter((receipt) =>
      Boolean(
        receipt.status && Number.isFinite(Date.parse(receipt.createdAt ?? "")),
      ),
    )
    .sort(
      (a, b) => Date.parse(b.createdAt ?? "") - Date.parse(a.createdAt ?? ""),
    );
}

function publicVisualMediaReceiptStatusOrUndefined(
  value: unknown,
): string | undefined {
  return value === "planned" ||
    value === "generated" ||
    value === "blocked" ||
    value === "skipped" ||
    value === "failed"
    ? value
    : undefined;
}

function countReceiptsInLastDay(
  receipts: PublicVisualMediaAssetReceiptSummary[],
  now: string | Date,
): number {
  const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);
  const cutoff =
    (Number.isFinite(nowMs) ? nowMs : Date.now()) - 24 * 60 * 60 * 1000;
  return receipts.filter((receipt) => {
    const createdAtMs = Date.parse(receipt.createdAt ?? "");
    return Number.isFinite(createdAtMs) && createdAtMs >= cutoff;
  }).length;
}

function asPositiveNumber(value: unknown, fallback: number): number {
  const numeric = asNumber(value, fallback);
  return numeric > 0 ? numeric : fallback;
}

function stringOrUndefined(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function normalizeSignalOutcome(
  outcome: unknown,
  riskProfile: unknown,
): TradingSignalOutcome {
  const candidate = typeof outcome === "string" ? outcome.toUpperCase() : "";
  if (isTradingSignalOutcome(candidate)) return candidate;
  if (isObject(riskProfile)) {
    const recommendation =
      typeof riskProfile.recommendation === "string"
        ? riskProfile.recommendation.toUpperCase()
        : "";
    if (isTradingSignalOutcome(recommendation)) return recommendation;
  }
  return "CAUTION";
}

export function isTradingSignalOutcome(
  value: unknown,
): value is TradingSignalOutcome {
  return (
    value === "BUY" ||
    value === "CAUTION" ||
    value === "BLOCK" ||
    value === "AVOID"
  );
}

function normalizeContractFlags(riskProfile: unknown): string[] {
  if (!isObject(riskProfile) || !Array.isArray(riskProfile.flags)) return [];
  return riskProfile.flags
    .filter(isObject)
    .filter((flag) => flag.detected === true)
    .map((flag) => stringOr(flag.description, "risk flag"))
    .filter(Boolean)
    .slice(0, 5);
}

// ── Plain-language decision microcopy ─────────────────────────────────────────
// Surface *why* an agent reached a decision in human terms instead of raw tokens.
// Already-human descriptions (from RiskFlag.description) pass through unchanged.
const SIGNAL_FLAG_COPY: Record<string, string> = {
  "fallback-data": "Example data — no live signal yet",
  "paper-mode-only": "Paper mode — no live trades",
  low_liquidity: "Thin liquidity pool",
  deployer_new_wallet: "Brand-new deployer wallet",
  honeypot_risk: "Possible honeypot — selling may be blocked",
  high_tax: "High buy/sell tax",
  unverified_contract: "Unverified contract source",
  ownership_not_renounced: "Owner still controls the contract",
  mintable_supply: "Supply can still be minted",
  low_holder_count: "Very few holders",
  concentrated_holdings: "Supply concentrated in a few wallets",
};

/**
 * Translate a single risk-flag token into plain language. Known machine tokens
 * map to friendly copy; already-human descriptions pass through; unknown tokens
 * are de-snaked and capitalized.
 */
export function describeSignalFlag(flag: string): string {
  const raw = typeof flag === "string" ? flag.trim() : "";
  if (!raw) return "Risk flag";
  const key = raw.toLowerCase().replace(/\s+/g, "_");
  if (Object.hasOwn(SIGNAL_FLAG_COPY, raw)) return SIGNAL_FLAG_COPY[raw];
  if (Object.hasOwn(SIGNAL_FLAG_COPY, key)) return SIGNAL_FLAG_COPY[key];
  // Already a human-readable description (has spaces + lowercase) → keep as-is.
  if (/\s/.test(raw) && /[a-z]/.test(raw)) return raw;
  // Otherwise prettify a token: "deployer_new_wallet" → "Deployer new wallet".
  const pretty = raw.replace(/[_-]+/g, " ").trim();
  return pretty.charAt(0).toUpperCase() + pretty.slice(1);
}

/**
 * One-line, plain-language explanation of *why* a signal got its outcome and
 * what it means for the user. Never financial advice; always paper-first.
 */
export function explainSignalDecision(signal: PublicTradingSignal): string {
  const safety = `${signal.safetyScore}/100 safety`;
  switch (signal.outcome) {
    case "BUY":
      return `Cleared for the watchlist at ${safety} — strong enough to track, but it still needs guardrail review and explicit approval before any live trade.`;
    case "BLOCK":
    case "AVOID": {
      const why = signal.contractFlags.length
        ? ` (${describeSignalFlag(signal.contractFlags[0])})`
        : "";
      return `Blocked at ${safety}${why} — it failed the safety filter, so no position is ever opened. Kept visible as an invalidated signal.`;
    }
    case "CAUTION":
    default:
      return `Flagged CAUTION at ${safety} — not safe enough to act on, so it stays paper-only and is never auto-traded.`;
  }
}

function buildSignalThesis(
  outcome: TradingSignalOutcome,
  safetyScore: number,
  liquidityEth: number,
  contractFlags: string[],
): string {
  if (outcome === "BUY") {
    return `High-confidence paper signal: ${safetyScore}/100 safety with ${liquidityEth.toFixed(2)} ETH initial liquidity. Still requires guardrail review before live execution.`;
  }
  if (outcome === "BLOCK" || outcome === "AVOID") {
    return `Blocked by safety filter: ${contractFlags[0] ?? "risk score exceeded threshold"}. Public cockpit keeps this visible as an invalidated signal.`;
  }
  return `Watchlist-only signal: ${safetyScore}/100 safety score with ${contractFlags.length ? contractFlags.join(", ") : "limited confidence context"}. Keep in paper mode.`;
}

function buildTradingLessons(summary: TradingSignalSummary): string[] {
  return [
    `${summary.block} unsafe/noisy signal${summary.block === 1 ? "" : "s"} filtered before execution.`,
    `${summary.caution} watchlist signal${summary.caution === 1 ? "" : "s"} held for more evidence instead of apeing blind.`,
    "Live execution remains disabled until audited guardrails and explicit admin approval are verified.",
  ];
}

function ageMinutesFromIso(value: string): number | null {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return null;
  return Math.max(0, Math.round((Date.now() - timestamp) / 60_000));
}

function stringOr(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}
