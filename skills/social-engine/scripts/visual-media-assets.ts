import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { mkdir } from "node:fs/promises";

export type VisualMediaAssetStatus =
  | "planned"
  | "generated"
  | "blocked"
  | "skipped"
  | "failed";

export interface VisualMediaAssetReceipt {
  id: string;
  visualPlanId: string;
  provider: string;
  status: VisualMediaAssetStatus;
  promptHash: string;
  createdAt: string;
  assetUrl?: string;
  localPath?: string;
  platform?: string;
  aspectRatio?: "landscape" | "square" | "portrait" | string;
  width?: number;
  height?: number;
  reason?: string;
}

export interface VisualMediaAssetFile {
  receipts: VisualMediaAssetReceipt[];
}

export interface BuildMediaAssetReceiptInput {
  visualPlanId: string;
  provider: string;
  status: VisualMediaAssetStatus;
  prompt: string;
  assetUrl?: string;
  localPath?: string;
  platform?: string;
  aspectRatio?: "landscape" | "square" | "portrait" | string;
  width?: number;
  height?: number;
  reason?: string;
}

const SECRET_LINE_PATTERNS = [
  /\b(private[_\s-]?key|api[_\s-]?key|secret|token|bearer|password)\b\s*[:=]\s*\S+/gi,
  /https?:\/\/\S+/gi,
];

export function buildMediaAssetReceipt(
  input: BuildMediaAssetReceiptInput,
  options: { now?: string | Date } = {},
): VisualMediaAssetReceipt {
  const createdAt = normalizeNow(options.now);
  const visualPlanId = cleanString(input.visualPlanId) || "visual-plan";
  const provider = cleanString(input.provider) || "unknown";
  const promptHash = hashPrompt(input.prompt);

  return {
    id: `vma-${safeId(visualPlanId)}-${safeId(provider)}-${promptHash.slice(0, 16)}-${safeId(createdAt)}`,
    visualPlanId,
    provider,
    status: input.status,
    promptHash,
    createdAt,
    ...(cleanString(input.assetUrl) ? { assetUrl: cleanString(input.assetUrl) } : {}),
    ...(cleanString(input.localPath) ? { localPath: cleanString(input.localPath) } : {}),
    ...(cleanString(input.platform) ? { platform: cleanString(input.platform) } : {}),
    ...(cleanString(input.aspectRatio)
      ? { aspectRatio: cleanString(input.aspectRatio) }
      : {}),
    ...(isPositiveNumber(input.width) ? { width: input.width } : {}),
    ...(isPositiveNumber(input.height) ? { height: input.height } : {}),
    ...(cleanString(input.reason) ? { reason: cleanString(input.reason) } : {}),
  };
}

export function normalizeVisualMediaAssetReceipts(
  value: unknown,
): VisualMediaAssetFile {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { receipts: [] };
  }

  const raw = value as Partial<VisualMediaAssetFile>;
  return {
    receipts: Array.isArray(raw.receipts)
      ? raw.receipts.filter(isVisualMediaAssetReceipt).map(normalizeReceipt)
      : [],
  };
}

export async function readVisualMediaAssetReceipts(
  path: string,
): Promise<VisualMediaAssetFile> {
  try {
    return normalizeVisualMediaAssetReceipts(
      JSON.parse(await readFile(path, "utf-8")),
    );
  } catch {
    return { receipts: [] };
  }
}

export async function appendVisualMediaAssetReceipt(
  path: string,
  receipt: VisualMediaAssetReceipt,
  maxReceipts = 100,
): Promise<VisualMediaAssetFile> {
  const current = await readVisualMediaAssetReceipts(path);
  const limit = Math.max(1, Math.floor(maxReceipts));
  const next = {
    receipts: [normalizeReceipt(receipt), ...current.receipts].slice(0, limit),
  };
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(next, null, 2)}\n`);
  return next;
}

function hashPrompt(prompt: string): string {
  return createHash("sha256")
    .update(sanitizePromptForHash(prompt))
    .digest("hex");
}

function sanitizePromptForHash(value: string): string {
  let sanitized = value;
  for (const pattern of SECRET_LINE_PATTERNS) {
    sanitized = sanitized.replace(pattern, "[redacted]");
  }
  return sanitized.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
}

function isVisualMediaAssetReceipt(
  value: unknown,
): value is VisualMediaAssetReceipt {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const receipt = value as Partial<VisualMediaAssetReceipt>;
  return (
    typeof receipt.id === "string" &&
    typeof receipt.visualPlanId === "string" &&
    typeof receipt.provider === "string" &&
    isVisualMediaAssetStatus(receipt.status) &&
    typeof receipt.promptHash === "string" &&
    /^[a-f0-9]{64}$/i.test(receipt.promptHash) &&
    typeof receipt.createdAt === "string" &&
    optionalString(receipt.assetUrl) &&
    optionalString(receipt.localPath) &&
    optionalString(receipt.platform) &&
    optionalString(receipt.aspectRatio) &&
    optionalPositiveNumber(receipt.width) &&
    optionalPositiveNumber(receipt.height) &&
    optionalString(receipt.reason)
  );
}

function normalizeReceipt(
  receipt: VisualMediaAssetReceipt,
): VisualMediaAssetReceipt {
  return {
    id: receipt.id,
    visualPlanId: receipt.visualPlanId,
    provider: receipt.provider,
    status: receipt.status,
    promptHash: receipt.promptHash.toLowerCase(),
    createdAt: receipt.createdAt,
    ...(cleanString(receipt.assetUrl) ? { assetUrl: cleanString(receipt.assetUrl) } : {}),
    ...(cleanString(receipt.localPath) ? { localPath: cleanString(receipt.localPath) } : {}),
    ...(cleanString(receipt.platform) ? { platform: cleanString(receipt.platform) } : {}),
    ...(cleanString(receipt.aspectRatio)
      ? { aspectRatio: cleanString(receipt.aspectRatio) }
      : {}),
    ...(isPositiveNumber(receipt.width) ? { width: receipt.width } : {}),
    ...(isPositiveNumber(receipt.height) ? { height: receipt.height } : {}),
    ...(cleanString(receipt.reason) ? { reason: cleanString(receipt.reason) } : {}),
  };
}

function isVisualMediaAssetStatus(
  value: unknown,
): value is VisualMediaAssetStatus {
  return (
    value === "planned" ||
    value === "generated" ||
    value === "blocked" ||
    value === "skipped" ||
    value === "failed"
  );
}

function optionalString(value: unknown): boolean {
  return value === undefined || typeof value === "string";
}

function optionalPositiveNumber(value: unknown): boolean {
  return value === undefined || isPositiveNumber(value);
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function safeId(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function normalizeNow(value: string | Date | undefined): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value.trim()) return value.trim();
  return new Date().toISOString();
}
