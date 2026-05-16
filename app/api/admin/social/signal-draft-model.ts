import { readFile, writeFile } from "fs/promises";
import { dirname } from "path";
import { mkdir } from "fs/promises";
import type {
  PublicTradingSignal,
  TradingSignalOutcome,
} from "../../../lib/public-status";

export type SignalDraftStatus = "pending" | "approved" | "rejected" | "unsafe";
export type SignalDraftAction = Exclude<SignalDraftStatus, "pending">;
export type SignalSafetyDecision = "spotlight" | "watchlist" | "block";

export interface SignalDraftItem {
  id: string;
  signalId: string;
  source: "trading-signal";
  platform: "x";
  tokenAddress: string;
  poolAddress: string;
  pair: string;
  outcome: TradingSignalOutcome;
  safetyDecision: SignalSafetyDecision;
  safetyScore: number;
  riskScore: number;
  riskFlags: string[];
  thesis: string;
  draftText: string;
  status: SignalDraftStatus;
  createdAt: string;
  updatedAt: string;
  detectedAt: string;
}

export interface SignalDraftReceipt {
  id: string;
  draftItemId: string;
  action: SignalDraftAction;
  actor: string;
  note?: string;
  previousText?: string;
  finalText: string;
  createdAt: string;
}

export interface SignalDraftQueueFile {
  items: SignalDraftItem[];
  receipts: SignalDraftReceipt[];
}

export const VALID_SIGNAL_DRAFT_ACTIONS: SignalDraftAction[] = [
  "approved",
  "rejected",
  "unsafe",
];

const MAX_X_POST_LENGTH = 280;

export function createEmptySignalDraftQueue(): SignalDraftQueueFile {
  return { items: [], receipts: [] };
}

export function isSignalDraftAction(value: string): value is SignalDraftAction {
  return VALID_SIGNAL_DRAFT_ACTIONS.includes(value as SignalDraftAction);
}

export function normalizeSignalDraftQueue(
  value: unknown,
): SignalDraftQueueFile {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return createEmptySignalDraftQueue();
  }

  const raw = value as Partial<SignalDraftQueueFile>;
  const items = Array.isArray(raw.items)
    ? raw.items.filter(isSignalDraftItem).map(normalizeItem)
    : [];
  const receipts = Array.isArray(raw.receipts)
    ? raw.receipts.filter(isSignalDraftReceipt).map(normalizeReceipt)
    : [];

  return { items, receipts };
}

export async function readSignalDraftQueue(
  path: string,
): Promise<SignalDraftQueueFile> {
  try {
    const raw = await readFile(path, "utf-8");
    return normalizeSignalDraftQueue(JSON.parse(raw));
  } catch {
    return createEmptySignalDraftQueue();
  }
}

export async function writeSignalDraftQueue(
  path: string,
  queue: SignalDraftQueueFile,
): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(queue, null, 2)}\n`);
}

export function summarizeSignalDraftQueue(queue: SignalDraftQueueFile) {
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
    receipts: queue.receipts.length,
  };
}

export function buildSignalDraftsFromSignals(
  signals: PublicTradingSignal[],
  options: { now?: string } = {},
): SignalDraftItem[] {
  const now = options.now ?? new Date().toISOString();
  return signals.map((signal) => buildSignalDraft(signal, now));
}

export function syncSignalDraftQueue(
  queue: SignalDraftQueueFile,
  signals: PublicTradingSignal[],
  options: { now?: string } = {},
): SignalDraftQueueFile {
  const normalized = normalizeSignalDraftQueue(queue);
  const existingSignalIds = new Set(
    normalized.items.map((item) => item.signalId),
  );
  const draftsToAdd = buildSignalDraftsFromSignals(signals, options).filter(
    (draft) => !existingSignalIds.has(draft.signalId),
  );

  if (draftsToAdd.length === 0) return normalized;
  return {
    items: [...draftsToAdd, ...normalized.items],
    receipts: normalized.receipts,
  };
}

export function applySignalDraftAction(
  queue: SignalDraftQueueFile,
  input: {
    id: string;
    action: SignalDraftAction;
    actor: string;
    note?: string;
    editedText?: string;
    now?: string;
  },
): {
  queue: SignalDraftQueueFile;
  item: SignalDraftItem;
  receipt: SignalDraftReceipt;
} {
  const itemIndex = queue.items.findIndex((item) => item.id === input.id);
  if (itemIndex === -1) {
    throw new Error("Signal draft item not found.");
  }

  const now = input.now ?? new Date().toISOString();
  const existing = queue.items[itemIndex];
  const previousText = existing.draftText;
  const finalText = cleanString(input.editedText) || previousText;

  if (finalText.length > MAX_X_POST_LENGTH) {
    throw new Error(
      `Signal draft text must be ${MAX_X_POST_LENGTH} chars or less.`,
    );
  }

  const item: SignalDraftItem = {
    ...existing,
    draftText: finalText,
    status: input.action,
    updatedAt: now,
  };

  const receipt: SignalDraftReceipt = {
    id: `${input.id}-${input.action}-${Date.parse(now) || Date.now()}`,
    draftItemId: input.id,
    action: input.action,
    actor: input.actor,
    ...(cleanString(input.note) ? { note: cleanString(input.note) } : {}),
    ...(previousText !== finalText ? { previousText } : {}),
    finalText,
    createdAt: now,
  };

  const nextQueue = {
    items: queue.items.map((queueItem, index) =>
      index === itemIndex ? item : queueItem,
    ),
    receipts: [receipt, ...queue.receipts],
  };

  return { queue: nextQueue, item, receipt };
}

function buildSignalDraft(
  signal: PublicTradingSignal,
  now: string,
): SignalDraftItem {
  const safetyDecision = signalToSafetyDecision(signal);
  return {
    id: `sd-${safeId(signal.id)}`,
    signalId: signal.id,
    source: "trading-signal",
    platform: "x",
    tokenAddress: signal.tokenAddress,
    poolAddress: signal.poolAddress,
    pair: signal.pair,
    outcome: signal.outcome,
    safetyDecision,
    safetyScore: signal.safetyScore,
    riskScore: signal.riskScore,
    riskFlags: signal.contractFlags,
    thesis: signal.thesis,
    draftText: buildPublicSignalPost(signal, safetyDecision),
    status: "pending",
    createdAt: now,
    updatedAt: now,
    detectedAt: signal.detectedAt,
  };
}

function buildPublicSignalPost(
  signal: PublicTradingSignal,
  decision: SignalSafetyDecision,
): string {
  const flagText = signal.contractFlags.length
    ? ` Flags: ${signal.contractFlags.slice(0, 2).join(", ")}.`
    : "";
  const shortToken = `${signal.tokenAddress.slice(0, 6)}…${signal.tokenAddress.slice(-4)}`;

  const text =
    decision === "spotlight"
      ? `Base scanner paper signal: ${signal.pair} safety ${signal.safetyScore}/100, liquidity ${signal.liquidityEth.toFixed(2)} ETH. Watching ${shortToken} through guardrails before anything live. NFA 🟦`
      : decision === "block"
        ? `Blocked a risky Base scanner signal: ${signal.pair} safety ${signal.safetyScore}/100.${flagText} paper lane caught it before execution. NFA 🛡️🟦`
        : `Watchlist-only Base signal: ${signal.pair} safety ${signal.safetyScore}/100.${flagText} More evidence first, paper mode only. NFA 🟦`;

  return truncateForX(text);
}

function signalToSafetyDecision(
  signal: PublicTradingSignal,
): SignalSafetyDecision {
  if (
    signal.outcome === "BLOCK" ||
    signal.outcome === "AVOID" ||
    signal.riskScore >= 70
  ) {
    return "block";
  }
  if (
    signal.outcome === "BUY" &&
    signal.safetyScore >= 80 &&
    signal.riskScore <= 25
  ) {
    return "spotlight";
  }
  return "watchlist";
}

function isSignalDraftItem(value: unknown): value is SignalDraftItem {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Partial<SignalDraftItem>;
  return (
    typeof item.id === "string" &&
    typeof item.signalId === "string" &&
    typeof item.tokenAddress === "string" &&
    typeof item.poolAddress === "string" &&
    typeof item.draftText === "string"
  );
}

function isSignalDraftReceipt(value: unknown): value is SignalDraftReceipt {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const receipt = value as Partial<SignalDraftReceipt>;
  return (
    typeof receipt.id === "string" &&
    typeof receipt.draftItemId === "string" &&
    typeof receipt.action === "string" &&
    typeof receipt.actor === "string" &&
    typeof receipt.finalText === "string" &&
    typeof receipt.createdAt === "string"
  );
}

function normalizeItem(item: SignalDraftItem): SignalDraftItem {
  const now = new Date().toISOString();
  return {
    id: item.id,
    signalId: item.signalId,
    source: "trading-signal",
    platform: "x",
    tokenAddress: item.tokenAddress,
    poolAddress: item.poolAddress,
    pair: typeof item.pair === "string" ? item.pair : "WETH/USDC",
    outcome: isTradingSignalOutcome(item.outcome) ? item.outcome : "CAUTION",
    safetyDecision: isSignalSafetyDecision(item.safetyDecision)
      ? item.safetyDecision
      : "watchlist",
    safetyScore: clampNumber(item.safetyScore, 0, 100),
    riskScore: clampNumber(item.riskScore, 0, 100),
    riskFlags: Array.isArray(item.riskFlags)
      ? item.riskFlags.map(String).filter(Boolean)
      : [],
    thesis: typeof item.thesis === "string" ? item.thesis : "",
    draftText: truncateForX(item.draftText),
    status: isSignalDraftStatus(item.status) ? item.status : "pending",
    createdAt: typeof item.createdAt === "string" ? item.createdAt : now,
    updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : now,
    detectedAt: typeof item.detectedAt === "string" ? item.detectedAt : now,
  };
}

function normalizeReceipt(receipt: SignalDraftReceipt): SignalDraftReceipt {
  return {
    id: receipt.id,
    draftItemId: receipt.draftItemId,
    action: isSignalDraftAction(receipt.action) ? receipt.action : "rejected",
    actor: receipt.actor,
    ...(typeof receipt.note === "string" ? { note: receipt.note } : {}),
    ...(typeof receipt.previousText === "string"
      ? { previousText: receipt.previousText }
      : {}),
    finalText: receipt.finalText,
    createdAt: receipt.createdAt,
  };
}

function isSignalDraftStatus(value: unknown): value is SignalDraftStatus {
  return value === "pending" || isSignalDraftAction(String(value));
}

function isSignalSafetyDecision(value: unknown): value is SignalSafetyDecision {
  return value === "spotlight" || value === "watchlist" || value === "block";
}

function isTradingSignalOutcome(value: unknown): value is TradingSignalOutcome {
  return (
    value === "BUY" ||
    value === "CAUTION" ||
    value === "BLOCK" ||
    value === "AVOID"
  );
}

function safeId(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96);
}

function truncateForX(value: string): string {
  if (value.length <= MAX_X_POST_LENGTH) return value;
  return `${value.slice(0, MAX_X_POST_LENGTH - 1).trimEnd()}…`;
}

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function clampNumber(value: unknown, min: number, max: number): number {
  const num = typeof value === "number" && Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, num));
}
