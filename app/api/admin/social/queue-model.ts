import { readFile, writeFile } from "fs/promises";
import { dirname, resolve } from "path";
import { mkdir } from "fs/promises";
import { cleanString } from "@/app/lib/clean-string";

export const REPLY_QUEUE_RELATIVE_PATH =
  "skills/social-engine/data/reply-queue.json";

export function resolveReplyQueuePath(root = process.cwd()): string {
  return resolve(root, REPLY_QUEUE_RELATIVE_PATH);
}

export type ReplyQueueStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "regenerated"
  | "unsafe"
  | "posted";

export type ReplyQueueAction = Exclude<ReplyQueueStatus, "pending">;
export type PersistedReplyQueueStatus = Exclude<ReplyQueueStatus, "posted">;

export interface ReplyQueueMediaItem {
  kind: string;
  source?: string;
  tweetId?: string;
  altText?: string;
  visualDescription?: string;
  previewImageUrl?: string;
  url?: string;
  durationMs?: number;
}

export interface ReplyQueueThreadContext {
  conversationId?: string;
  referencedTweetIds?: string[];
}

export interface ReplyQueueItem {
  id: string;
  mentionId: string;
  mentionAuthor: string;
  mentionText: string;
  proposedReply: string;
  riskFlags: string[];
  styleTag: string;
  confidence: number;
  status: ReplyQueueStatus;
  createdAt: string;
  updatedAt: string;
  source?: string;
  reviewReason?: string;
  context?: string;
  media?: ReplyQueueMediaItem[];
  thread?: ReplyQueueThreadContext;
}

export interface ReplyQueueReceipt {
  id: string;
  queueItemId: string;
  action: ReplyQueueStatus;
  actor: string;
  note?: string;
  previousReply?: string;
  finalReply?: string;
  platformPostId?: string;
  createdAt: string;
}

export interface ReplyQueueFile {
  items: ReplyQueueItem[];
  receipts: ReplyQueueReceipt[];
}

export const VALID_REPLY_QUEUE_ACTIONS: ReplyQueueAction[] = [
  "approved",
  "rejected",
  "regenerated",
  "unsafe",
  "posted",
];

export function createEmptyReplyQueue(): ReplyQueueFile {
  return { items: [], receipts: [] };
}

export function isReplyQueueAction(value: string): value is ReplyQueueAction {
  return VALID_REPLY_QUEUE_ACTIONS.includes(value as ReplyQueueAction);
}

export function normalizeReplyQueue(value: unknown): ReplyQueueFile {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return createEmptyReplyQueue();
  }

  const raw = value as Partial<ReplyQueueFile>;
  const items = Array.isArray(raw.items)
    ? raw.items.filter(isReplyQueueItem).map(normalizeItem)
    : [];
  const receipts = Array.isArray(raw.receipts)
    ? raw.receipts.filter(isReplyQueueReceipt).map(normalizeReceipt)
    : [];

  return { items, receipts };
}

export async function readReplyQueue(path: string): Promise<ReplyQueueFile> {
  try {
    const raw = await readFile(path, "utf-8");
    return normalizeReplyQueue(JSON.parse(raw));
  } catch {
    return createEmptyReplyQueue();
  }
}

export async function writeReplyQueue(
  path: string,
  queue: ReplyQueueFile,
): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(queue, null, 2)}\n`);
}

export function summarizeReplyQueue(queue: ReplyQueueFile) {
  const counts = queue.items.reduce<Record<string, number>>((acc, item) => {
    acc[item.status] = (acc[item.status] ?? 0) + 1;
    return acc;
  }, {});

  return {
    total: queue.items.length,
    pending: counts.pending ?? 0,
    approved: counts.approved ?? 0,
    rejected: counts.rejected ?? 0,
    unsafe: counts.unsafe ?? 0,
    regenerated: counts.regenerated ?? 0,
    posted: counts.posted ?? 0,
    receipts: queue.receipts.length,
  };
}

export function summarizeReplyQueueReviewPosture(queue: ReplyQueueFile) {
  const mediaReview = queue.items.filter((item) =>
    getReplyQueueActionPosture(item).reasons.includes(
      "media_requires_visual_analysis",
    ),
  ).length;
  const linkAnalysisRequired = queue.items.filter((item) =>
    getReplyQueueActionPosture(item).reasons.includes("link_analysis_required"),
  ).length;
  const humanReview = queue.items.filter((item) =>
    getReplyQueueActionPosture(item).reasons.includes("pending_review"),
  ).length;

  return {
    mediaReview,
    linkAnalysisRequired,
    humanReview,
  };
}

export type GlobalAlphaRecommendedAction =
  | "quote"
  | "repost"
  | "review"
  | "skip";

export interface GlobalAlphaScoutSummary {
  total: number;
  pending: number;
  approved: number;
  recommendedQuote: number;
  recommendedRepost: number;
  recommendedReview: number;
  latestQueuedAt?: string;
  topConfidence: number;
}

export interface GlobalAlphaQueueInsight {
  recommendedAction: GlobalAlphaRecommendedAction;
  source: string;
  confidenceLabel: string;
  reason: string;
}

export function summarizeGlobalAlphaScoutQueue(
  queue: ReplyQueueFile,
): GlobalAlphaScoutSummary {
  const alphaItems = queue.items.filter(isGlobalAlphaScoutItem);
  const summary: GlobalAlphaScoutSummary = {
    total: alphaItems.length,
    pending: 0,
    approved: 0,
    recommendedQuote: 0,
    recommendedRepost: 0,
    recommendedReview: 0,
    topConfidence: 0,
  };

  for (const item of alphaItems) {
    if (item.status === "pending") summary.pending += 1;
    if (item.status === "approved") summary.approved += 1;
    const action = getGlobalAlphaRecommendedAction(item);
    if (action === "quote") summary.recommendedQuote += 1;
    if (action === "repost") summary.recommendedRepost += 1;
    if (action === "review") summary.recommendedReview += 1;
    summary.topConfidence = Math.max(summary.topConfidence, item.confidence);
    const queuedAt = item.updatedAt || item.createdAt;
    if (
      queuedAt &&
      (!summary.latestQueuedAt ||
        Date.parse(queuedAt) > Date.parse(summary.latestQueuedAt))
    ) {
      summary.latestQueuedAt = queuedAt;
    }
  }

  summary.topConfidence = Math.round(summary.topConfidence * 100) / 100;
  return summary;
}

export function getGlobalAlphaQueueInsight(
  item: ReplyQueueItem,
): GlobalAlphaQueueInsight | null {
  if (!isGlobalAlphaScoutItem(item)) return null;

  return {
    recommendedAction: getGlobalAlphaRecommendedAction(item),
    source: item.source ?? "global-alpha-scout",
    confidenceLabel: `${Math.round(item.confidence * 100)}%`,
    reason: getGlobalAlphaReason(item),
  };
}

export interface ReplyQueueActionPosture {
  canPostLive: boolean;
  label: string;
  reasons: string[];
}

export interface ReplyQueueReceiptLedgerItem {
  id: string;
  queueItemId: string;
  action: ReplyQueueStatus;
  actorLabel: string;
  hasNote: boolean;
  hasReplyDiff: boolean;
  createdAt: string;
  finalReplyPreview?: string;
}

export interface ReplyQueueReceiptLedger {
  summary: {
    total: number;
    approved: number;
    rejected: number;
    regenerated: number;
    unsafe: number;
    posted: number;
  };
  items: ReplyQueueReceiptLedgerItem[];
}

export function getReplyQueueActionPosture(
  item: ReplyQueueItem,
): ReplyQueueActionPosture {
  const requiresMediaGrounding =
    item.reviewReason === "media_requires_visual_analysis" ||
    item.riskFlags.includes("media_requires_visual_analysis");
  const requiresLinkAnalysis =
    item.reviewReason === "link_analysis_required" ||
    item.riskFlags.includes("link_analysis_required");

  if (requiresMediaGrounding) {
    return {
      canPostLive: false,
      label: "Media grounding required",
      reasons: ["media_requires_visual_analysis"],
    };
  }
  if (requiresLinkAnalysis) {
    return {
      canPostLive: false,
      label: "Link analysis required",
      reasons: ["link_analysis_required"],
    };
  }
  if (item.status !== "approved") {
    return {
      canPostLive: false,
      label: "Approval required",
      reasons: ["pending_review"],
    };
  }

  return {
    canPostLive: true,
    label: "Approved for live-post gate",
    reasons: [],
  };
}

export function buildReplyQueueReceiptLedger(
  queue: ReplyQueueFile,
): ReplyQueueReceiptLedger {
  const summary = {
    total: queue.receipts.length,
    approved: 0,
    rejected: 0,
    regenerated: 0,
    unsafe: 0,
    posted: 0,
  };

  const items = queue.receipts.map((receipt) => {
    if (receipt.action in summary && receipt.action !== "pending") {
      summary[receipt.action as ReplyQueueAction] += 1;
    }

    return {
      id: receipt.id,
      queueItemId: receipt.queueItemId,
      action: receipt.action,
      actorLabel: formatReceiptActorLabel(receipt.actor),
      hasNote: Boolean(cleanString(receipt.note)),
      hasReplyDiff: Boolean(
        receipt.previousReply && receipt.previousReply !== receipt.finalReply,
      ),
      createdAt: receipt.createdAt,
      ...(cleanString(receipt.finalReply)
        ? { finalReplyPreview: cleanString(receipt.finalReply).slice(0, 96) }
        : {}),
    };
  });

  return { summary, items };
}

export function applyReplyQueueAction(
  queue: ReplyQueueFile,
  input: {
    id: string;
    action: ReplyQueueAction;
    actor: string;
    note?: string;
    proposedReply?: string;
    now?: string;
  },
): { queue: ReplyQueueFile; item: ReplyQueueItem; receipt: ReplyQueueReceipt } {
  const itemIndex = queue.items.findIndex((item) => item.id === input.id);
  if (itemIndex === -1) {
    throw new Error("Reply queue item not found.");
  }

  const now = input.now ?? new Date().toISOString();
  const existing = queue.items[itemIndex];
  const previousReply = existing.proposedReply;
  const finalReply =
    input.action === "regenerated"
      ? cleanString(input.proposedReply) || previousReply
      : existing.proposedReply;
  const nextStatus: ReplyQueueStatus =
    input.action === "posted" ? existing.status : input.action;

  const item: ReplyQueueItem = {
    ...existing,
    proposedReply: finalReply,
    status: nextStatus,
    updatedAt: now,
  };

  const receipt: ReplyQueueReceipt = {
    id: `${input.id}-${input.action}-${Date.parse(now) || Date.now()}`,
    queueItemId: input.id,
    action: input.action,
    actor: input.actor,
    ...(cleanString(input.note) ? { note: cleanString(input.note) } : {}),
    ...(previousReply !== finalReply ? { previousReply } : {}),
    finalReply,
    createdAt: now,
  };

  const nextQueue: ReplyQueueFile = {
    items: queue.items.map((queueItem, index) =>
      index === itemIndex ? item : queueItem,
    ),
    receipts: [receipt, ...queue.receipts],
  };

  return { queue: nextQueue, item, receipt };
}

function isReplyQueueItem(value: unknown): value is ReplyQueueItem {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Partial<ReplyQueueItem>;
  return (
    typeof item.id === "string" &&
    typeof item.mentionId === "string" &&
    typeof item.mentionAuthor === "string" &&
    typeof item.mentionText === "string" &&
    typeof item.proposedReply === "string"
  );
}

function isReplyQueueReceipt(value: unknown): value is ReplyQueueReceipt {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const receipt = value as Partial<ReplyQueueReceipt>;
  return (
    typeof receipt.id === "string" &&
    typeof receipt.queueItemId === "string" &&
    typeof receipt.action === "string" &&
    typeof receipt.actor === "string" &&
    typeof receipt.createdAt === "string"
  );
}

function normalizeItem(item: ReplyQueueItem): ReplyQueueItem {
  const now = new Date().toISOString();
  return {
    id: item.id,
    mentionId: item.mentionId,
    mentionAuthor: item.mentionAuthor,
    mentionText: item.mentionText,
    proposedReply: item.proposedReply,
    riskFlags: Array.isArray(item.riskFlags)
      ? item.riskFlags.map(String).filter(Boolean)
      : [],
    styleTag: typeof item.styleTag === "string" ? item.styleTag : "community",
    confidence:
      typeof item.confidence === "number" && Number.isFinite(item.confidence)
        ? Math.max(0, Math.min(1, item.confidence))
        : 0,
    status: isReplyQueueStatus(item.status) ? item.status : "pending",
    createdAt: typeof item.createdAt === "string" ? item.createdAt : now,
    updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : now,
    ...(typeof item.source === "string" ? { source: item.source } : {}),
    ...(typeof item.reviewReason === "string"
      ? { reviewReason: cleanString(item.reviewReason).slice(0, 120) }
      : {}),
    ...(typeof item.context === "string"
      ? { context: cleanString(item.context).slice(0, 4000) }
      : {}),
    ...(Array.isArray(item.media)
      ? {
          media: item.media
            .map(normalizeMediaItem)
            .filter(Boolean) as ReplyQueueMediaItem[],
        }
      : {}),
    ...(item.thread &&
    typeof item.thread === "object" &&
    !Array.isArray(item.thread)
      ? { thread: normalizeThreadContext(item.thread) }
      : {}),
  };
}

function normalizeMediaItem(item: unknown): ReplyQueueMediaItem | null {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  const raw = item as Partial<ReplyQueueMediaItem>;
  if (typeof raw.kind !== "string" || !raw.kind.trim()) return null;
  return {
    kind: cleanString(raw.kind).slice(0, 32),
    ...(typeof raw.source === "string"
      ? { source: cleanString(raw.source).slice(0, 40) }
      : {}),
    ...(typeof raw.tweetId === "string"
      ? { tweetId: cleanString(raw.tweetId).slice(0, 40) }
      : {}),
    ...(typeof raw.altText === "string"
      ? { altText: cleanString(raw.altText).slice(0, 500) }
      : {}),
    ...(typeof raw.visualDescription === "string"
      ? { visualDescription: cleanString(raw.visualDescription).slice(0, 500) }
      : {}),
    ...(typeof raw.previewImageUrl === "string"
      ? { previewImageUrl: cleanString(raw.previewImageUrl).slice(0, 500) }
      : {}),
    ...(typeof raw.url === "string"
      ? { url: cleanString(raw.url).slice(0, 500) }
      : {}),
    ...(typeof raw.durationMs === "number" && Number.isFinite(raw.durationMs)
      ? { durationMs: Math.max(0, Math.round(raw.durationMs)) }
      : {}),
  };
}

function normalizeThreadContext(
  thread: ReplyQueueThreadContext,
): ReplyQueueThreadContext {
  const referencedTweetIds = Array.isArray(thread.referencedTweetIds)
    ? thread.referencedTweetIds
        .map(String)
        .map(cleanString)
        .filter(Boolean)
        .slice(0, 8)
    : undefined;
  return {
    ...(typeof thread.conversationId === "string"
      ? { conversationId: cleanString(thread.conversationId).slice(0, 40) }
      : {}),
    ...(referencedTweetIds && referencedTweetIds.length > 0
      ? { referencedTweetIds }
      : {}),
  };
}

function normalizeReceipt(receipt: ReplyQueueReceipt): ReplyQueueReceipt {
  return {
    id: receipt.id,
    queueItemId: receipt.queueItemId,
    action: isReplyQueueStatus(receipt.action) ? receipt.action : "rejected",
    actor: receipt.actor,
    ...(typeof receipt.note === "string" ? { note: receipt.note } : {}),
    ...(typeof receipt.previousReply === "string"
      ? { previousReply: receipt.previousReply }
      : {}),
    ...(typeof receipt.finalReply === "string"
      ? { finalReply: receipt.finalReply }
      : {}),
    ...(typeof receipt.platformPostId === "string"
      ? { platformPostId: receipt.platformPostId }
      : {}),
    createdAt: receipt.createdAt,
  };
}

function isGlobalAlphaScoutItem(item: ReplyQueueItem): boolean {
  return (
    item.source === "global-alpha-ingestion" ||
    item.source === "global-alpha-scout" ||
    item.styleTag.startsWith("global-alpha-") ||
    item.riskFlags.includes("global_alpha_watch")
  );
}

function getGlobalAlphaRecommendedAction(
  item: ReplyQueueItem,
): GlobalAlphaRecommendedAction {
  const haystack = [
    item.styleTag,
    item.reviewReason,
    item.context,
    ...item.riskFlags,
  ]
    .filter(Boolean)
    .join("\n")
    .toLowerCase();

  if (/recommended[_ -]?quote|recommended action:\s*quote/.test(haystack)) {
    return "quote";
  }
  if (/recommended[_ -]?repost|recommended action:\s*repost/.test(haystack)) {
    return "repost";
  }
  if (/recommended[_ -]?skip|recommended action:\s*skip/.test(haystack)) {
    return "skip";
  }
  return "review";
}

function getGlobalAlphaReason(item: ReplyQueueItem): string {
  const contextReason = item.context?.match(/^reason:\s*(.+)$/im)?.[1];
  return (
    cleanString(contextReason).slice(0, 120) ||
    cleanString(item.reviewReason).slice(0, 120) ||
    "global alpha scout recommendation"
  );
}

function isReplyQueueStatus(value: unknown): value is ReplyQueueStatus {
  return (
    value === "pending" ||
    value === "approved" ||
    value === "rejected" ||
    value === "regenerated" ||
    value === "unsafe" ||
    value === "posted"
  );
}

function formatReceiptActorLabel(actor: unknown): string {
  const value = cleanString(actor);
  if (!value) return "unknown";
  if (/^0x[a-fA-F0-9]{40}$/.test(value)) {
    return `${value.slice(0, 6).toLowerCase()}…${value.slice(-4).toLowerCase()}`;
  }
  return value.replace(/[^a-zA-Z0-9_@.:-]/g, "").slice(0, 32) || "unknown";
}
