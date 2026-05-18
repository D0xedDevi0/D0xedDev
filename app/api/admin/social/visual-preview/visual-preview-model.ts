import { readFile, writeFile } from "fs/promises";
import { dirname } from "path";
import { mkdir } from "fs/promises";

export const DEFAULT_FAL_IMAGE_MODEL_ID = "fal-ai/flux/schnell";
export const VISUAL_MEDIA_PROVIDER_APPROVAL = "APPROVE VISUAL GENERATION";
export const BASE_BLUE = "#0052FF";
export const ELECTRIC_BLUE = "#0000FF";

export type VisualPlatform = "twitter" | "farcaster" | "moltbook" | "telegram";
export type VisualPlanMode = "disabled" | "dry-run" | "generate";

export interface VisualPostInput {
  text: string;
  style?: string;
  platform?: VisualPlatform | string;
  topic?: string;
  visualEngineEnabled?: boolean;
  falApiKeyConfigured?: boolean;
  socialDryRun?: boolean;
}

export interface VisualAttachmentPlan {
  shouldGenerate: boolean;
  mode: VisualPlanMode;
  reason?: string;
  prompt?: string;
  aspectRatio?: "landscape";
  platform?: string;
}

export interface FalVisualMediaRuntimeConfig {
  provider: "fal-ai";
  modelId: string;
  apiKeyConfigured: boolean;
  allowProviderCall: boolean;
  maxImagesPerRun: number;
  reason?: string;
}

export interface VisualPreviewInput {
  text: string;
  style?: string;
  topic?: string;
  platform?: VisualPlatform | string;
}

export interface VisualPreviewGates {
  visualEngineEnabled: boolean;
  falApiKeyConfigured: boolean;
  socialDryRun: boolean;
  providerCallsEnabled: boolean;
  visualProviderApproved: boolean;
  visualMediaBudgetAvailable: boolean;
}

export interface VisualPreviewResult {
  id: string;
  mode: "preview-only";
  input: Required<VisualPreviewInput>;
  gates: VisualPreviewGates;
  visualPlan: VisualAttachmentPlan;
  mediaReadiness: VisualMediaReadiness;
  providerCallAllowed: false;
  livePostAllowed: false;
  createdAt: string;
}

export interface VisualMediaReadiness {
  planMode: VisualAttachmentPlan["mode"];
  canGenerateInRuntime: boolean;
  previewEndpointProviderCallsEnabled: false;
  requiredRuntimeGates: string[];
}

export interface VisualPreviewReceipt {
  id: string;
  previewId: string;
  action: "previewed";
  actor: string;
  note?: string;
  visualPlan: VisualAttachmentPlan;
  providerCallAllowed: false;
  livePostAllowed: false;
  createdAt: string;
}

export interface VisualPreviewReceiptFile {
  receipts: VisualPreviewReceipt[];
}

const SECRET_LINE_PATTERNS = [
  /\b(private[_\s-]?key|api[_\s-]?key|secret|token|bearer|password)\b\s*[:=]\s*\S+/gi,
  /https?:\/\/\S+/gi,
];

export function sanitizeVisualPromptSeed(value: string): string {
  let sanitized = value;
  for (const pattern of SECRET_LINE_PATTERNS) {
    sanitized = sanitized.replace(pattern, "[redacted]");
  }

  return sanitized
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}

export function buildVisualPrompt(input: VisualPostInput): string {
  const postSeed =
    sanitizeVisualPromptSeed(input.text) ||
    "Based AI builder shipping agent-native x402 rails on Base.";
  const style =
    sanitizeVisualPromptSeed(input.style ?? "builder alpha") || "builder alpha";
  const topic =
    sanitizeVisualPromptSeed(input.topic ?? "Base ecosystem") ||
    "Base ecosystem";

  const prompt = [
    "D0xedDev / DEVIO branded social image for a Base-native AI builder post.",
    `Post context: ${postSeed}`,
    `Topic: ${topic}. Style lane: ${style}.`,
    `Palette: Base blue ${BASE_BLUE}, electric blue ${ELECTRIC_BLUE}, deep navy/black, cyan glow.`,
    "Visual direction: premium cyberpunk HUD, clean high-contrast composition, tasteful grid/light trails, no clutter.",
    "Brand locks: include subtle D0xedDev and DEVIO identity cues; no impersonation, no logos other than abstract Base-blue geometry unless provided by the operator.",
    "Safety text: no financial advice, no guaranteed profits, no private data, no API keys, no wallet seed phrases.",
    "Output: 16:9 landscape social card, readable on mobile, strong hook space, no tiny text.",
  ].join(" ");

  return prompt.slice(0, 900);
}

export function planVisualAttachment(
  input: VisualPostInput,
): VisualAttachmentPlan {
  const prompt = buildVisualPrompt(input);

  if (!input.visualEngineEnabled) {
    return {
      shouldGenerate: false,
      mode: "disabled",
      reason: "VISUAL_ENGINE_ENABLED is not true.",
    };
  }

  if (!input.falApiKeyConfigured) {
    return {
      shouldGenerate: false,
      mode: "dry-run",
      reason: "FAL_AI_API_KEY is not configured; returning prompt only.",
      prompt,
      aspectRatio: "landscape",
      platform: input.platform ?? "twitter",
    };
  }

  if (input.socialDryRun) {
    return {
      shouldGenerate: false,
      mode: "dry-run",
      reason:
        "SOCIAL_DRY_RUN is true; dry-run visual generation is planned but not executed.",
      prompt,
      aspectRatio: "landscape",
      platform: input.platform ?? "twitter",
    };
  }

  return {
    shouldGenerate: true,
    mode: "generate",
    prompt,
    aspectRatio: "landscape",
    platform: input.platform ?? "twitter",
  };
}

export function buildFalVisualMediaRuntimeConfig(
  env: NodeJS.ProcessEnv = process.env,
): FalVisualMediaRuntimeConfig {
  const modelId = cleanString(env.FAL_AI_MODEL_ID) || DEFAULT_FAL_IMAGE_MODEL_ID;
  const maxImagesPerRun = parseMaxImagesPerRun(
    env.VISUAL_MEDIA_MAX_IMAGES_PER_RUN,
  );
  const apiKeyConfigured = Boolean(cleanString(env.FAL_AI_API_KEY));
  const base = {
    provider: "fal-ai" as const,
    modelId,
    apiKeyConfigured,
    maxImagesPerRun,
  };

  if (env.VISUAL_ENGINE_ENABLED !== "true") {
    return {
      ...base,
      allowProviderCall: false,
      reason: "VISUAL_ENGINE_ENABLED is not true.",
    };
  }

  if (env.SOCIAL_DRY_RUN !== "false") {
    return {
      ...base,
      allowProviderCall: false,
      reason: "SOCIAL_DRY_RUN must be false before paid visual provider calls.",
    };
  }

  if (env.VISUAL_MEDIA_PROVIDER_CALLS_ENABLED !== "true") {
    return {
      ...base,
      allowProviderCall: false,
      reason: "VISUAL_MEDIA_PROVIDER_CALLS_ENABLED is not true.",
    };
  }

  if (env.VISUAL_MEDIA_PROVIDER_APPROVED !== VISUAL_MEDIA_PROVIDER_APPROVAL) {
    return {
      ...base,
      allowProviderCall: false,
      reason:
        "VISUAL_MEDIA_PROVIDER_APPROVED must equal APPROVE VISUAL GENERATION.",
    };
  }

  if (!apiKeyConfigured) {
    return {
      ...base,
      allowProviderCall: false,
      reason: "FAL_AI_API_KEY is not configured.",
    };
  }

  if (maxImagesPerRun < 1) {
    return {
      ...base,
      allowProviderCall: false,
      reason: "VISUAL_MEDIA_MAX_IMAGES_PER_RUN budget must be at least 1.",
    };
  }

  return {
    ...base,
    allowProviderCall: true,
  };
}

export function buildVisualPreview(
  input: VisualPreviewInput,
  options: { env?: Record<string, string | undefined>; now?: Date } = {},
): VisualPreviewResult {
  const env = options.env ?? process.env;
  const createdAt = (options.now ?? new Date()).toISOString();
  const normalized = normalizeVisualPreviewInput(input);
  const runtimeConfig = buildFalVisualMediaRuntimeConfig(env as NodeJS.ProcessEnv);
  const gates: VisualPreviewGates = {
    visualEngineEnabled: env.VISUAL_ENGINE_ENABLED === "true",
    falApiKeyConfigured: runtimeConfig.apiKeyConfigured,
    socialDryRun: env.SOCIAL_DRY_RUN !== "false",
    providerCallsEnabled: env.VISUAL_MEDIA_PROVIDER_CALLS_ENABLED === "true",
    visualProviderApproved:
      env.VISUAL_MEDIA_PROVIDER_APPROVED === VISUAL_MEDIA_PROVIDER_APPROVAL,
    visualMediaBudgetAvailable: runtimeConfig.maxImagesPerRun >= 1,
  };

  const visualPlan = planVisualAttachment({
    ...normalized,
    visualEngineEnabled: gates.visualEngineEnabled,
    falApiKeyConfigured: gates.falApiKeyConfigured,
    socialDryRun: gates.socialDryRun,
  });

  return {
    id: `vp-${safeId(createdAt)}-${safeId(normalized.text).slice(0, 16)}`,
    mode: "preview-only",
    input: normalized,
    gates,
    visualPlan,
    mediaReadiness: summarizeVisualMediaReadiness(visualPlan, gates),
    providerCallAllowed: false,
    livePostAllowed: false,
    createdAt,
  };
}

export function summarizeVisualMediaReadiness(
  visualPlan: VisualAttachmentPlan,
  gates: VisualPreviewGates,
): VisualMediaReadiness {
  const requiredRuntimeGates: string[] = [];
  if (!gates.visualEngineEnabled) requiredRuntimeGates.push("VISUAL_ENGINE_ENABLED=true");
  if (!gates.falApiKeyConfigured) requiredRuntimeGates.push("FAL_AI_API_KEY configured");
  if (gates.socialDryRun) requiredRuntimeGates.push("SOCIAL_DRY_RUN=false");
  if (!gates.providerCallsEnabled) {
    requiredRuntimeGates.push("VISUAL_MEDIA_PROVIDER_CALLS_ENABLED=true");
  }
  if (!gates.visualProviderApproved) {
    requiredRuntimeGates.push(
      "VISUAL_MEDIA_PROVIDER_APPROVED=APPROVE VISUAL GENERATION",
    );
  }
  if (!gates.visualMediaBudgetAvailable) {
    requiredRuntimeGates.push("VISUAL_MEDIA_MAX_IMAGES_PER_RUN>=1");
  }

  return {
    planMode: visualPlan.mode,
    canGenerateInRuntime:
      visualPlan.mode === "generate" &&
      gates.visualEngineEnabled &&
      gates.falApiKeyConfigured &&
      !gates.socialDryRun &&
      gates.providerCallsEnabled &&
      gates.visualProviderApproved &&
      gates.visualMediaBudgetAvailable,
    previewEndpointProviderCallsEnabled: false,
    requiredRuntimeGates,
  };
}

export function createVisualPreviewReceipt(
  preview: VisualPreviewResult,
  input: { actor: string; note?: string; now?: string },
): VisualPreviewReceipt {
  const createdAt = input.now ?? new Date().toISOString();
  const note = cleanString(input.note);
  return {
    id: `${preview.id}-previewed-${Date.parse(createdAt) || Date.now()}`,
    previewId: preview.id,
    action: "previewed",
    actor: input.actor.toLowerCase(),
    ...(note ? { note } : {}),
    visualPlan: preview.visualPlan,
    providerCallAllowed: false,
    livePostAllowed: false,
    createdAt,
  };
}

export function normalizeVisualPreviewReceipts(
  value: unknown,
): VisualPreviewReceiptFile {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { receipts: [] };
  }
  const raw = value as Partial<VisualPreviewReceiptFile>;
  return {
    receipts: Array.isArray(raw.receipts)
      ? raw.receipts.filter(isVisualPreviewReceipt).map(normalizeReceipt)
      : [],
  };
}

export async function readVisualPreviewReceipts(
  path: string,
): Promise<VisualPreviewReceiptFile> {
  try {
    return normalizeVisualPreviewReceipts(
      JSON.parse(await readFile(path, "utf-8")),
    );
  } catch {
    return { receipts: [] };
  }
}

export async function appendVisualPreviewReceipt(
  path: string,
  receipt: VisualPreviewReceipt,
): Promise<VisualPreviewReceiptFile> {
  const current = await readVisualPreviewReceipts(path);
  const next = { receipts: [receipt, ...current.receipts].slice(0, 100) };
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(next, null, 2)}\n`);
  return next;
}

function normalizeVisualPreviewInput(
  input: VisualPreviewInput,
): Required<VisualPreviewInput> {
  const text = sanitizeVisualPromptSeed(input.text);
  return {
    text:
      text ||
      "Based AI builder shipping Base-blue visual rails with no private data.",
    style:
      sanitizeVisualPromptSeed(input.style ?? "admin preview") ||
      "admin preview",
    topic:
      sanitizeVisualPromptSeed(input.topic ?? "Base ecosystem") ||
      "Base ecosystem",
    platform:
      sanitizeVisualPromptSeed(String(input.platform ?? "twitter")) ||
      "twitter",
  };
}

function isVisualPreviewReceipt(value: unknown): value is VisualPreviewReceipt {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const receipt = value as Partial<VisualPreviewReceipt>;
  return (
    typeof receipt.id === "string" &&
    typeof receipt.previewId === "string" &&
    receipt.action === "previewed" &&
    typeof receipt.actor === "string" &&
    typeof receipt.createdAt === "string" &&
    Boolean(receipt.visualPlan) &&
    typeof receipt.visualPlan === "object"
  );
}

function normalizeReceipt(receipt: VisualPreviewReceipt): VisualPreviewReceipt {
  return {
    id: receipt.id,
    previewId: receipt.previewId,
    action: "previewed",
    actor: receipt.actor,
    ...(typeof receipt.note === "string" ? { note: receipt.note } : {}),
    visualPlan: receipt.visualPlan,
    providerCallAllowed: false,
    livePostAllowed: false,
    createdAt: receipt.createdAt,
  };
}

function parseMaxImagesPerRun(value: unknown): number {
  if (value === undefined || value === null || value === "") return 1;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 1;
  return Math.max(0, Math.floor(parsed));
}

function safeId(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}
