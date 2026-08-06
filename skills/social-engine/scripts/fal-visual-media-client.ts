import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { VisualMediaProviderClient } from "./visual-media-provider";

export const DEFAULT_FAL_IMAGE_MODEL_ID = "fal-ai/flux/schnell";
export const VISUAL_MEDIA_PROVIDER_APPROVAL = "APPROVE VISUAL GENERATION";

export interface FalVisualMediaRuntimeConfig {
  provider: "fal-ai";
  modelId: string;
  apiKeyConfigured: boolean;
  allowProviderCall: boolean;
  maxImagesPerRun: number;
  /**
   * When true, generation may run but uploads to X are suppressed (text-only
   * post, receipt still produced). A canary guard so generation can go live
   * before public image posting is explicitly enabled.
   */
  betaSafeMode: boolean;
  reason?: string;
}

export interface FalVisualMediaClientOptions {
  apiKey: string;
  modelId?: string;
  fetchImpl?: typeof fetch;
}

export interface FalImageGenerationResult {
  assetUrl?: string;
  localPath?: string;
  width?: number;
  height?: number;
}

export function buildFalVisualMediaRuntimeConfig(
  env: NodeJS.ProcessEnv = process.env,
): FalVisualMediaRuntimeConfig {
  const modelId = cleanString(env.FAL_AI_MODEL_ID) || DEFAULT_FAL_IMAGE_MODEL_ID;
  const maxImagesPerRun = parseMaxImagesPerRun(env.VISUAL_MEDIA_MAX_IMAGES_PER_RUN);
  const apiKeyConfigured = Boolean(cleanString(env.FAL_AI_API_KEY));
  const base = {
    provider: "fal-ai" as const,
    modelId,
    apiKeyConfigured,
    maxImagesPerRun,
    betaSafeMode: env.VISUAL_ENGINE_BETA_SAFE_MODE === "true",
  };

  if (env.VISUAL_ENGINE_ENABLED !== "true") {
    return {
      ...base,
      allowProviderCall: false,
      reason: "VISUAL_ENGINE_ENABLED is not true.",
    };
  }

  // Beta safe mode: generation is permitted past this point, but public image
  // upload is suppressed until the operator explicitly disables safe mode.
  if (base.betaSafeMode) {
    return {
      ...base,
      allowProviderCall: false,
      reason:
        "VISUAL_ENGINE_BETA_SAFE_MODE is true — generation/upload suppressed (text-only canary).",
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

export function buildFalVisualMediaClient(
  options: FalVisualMediaClientOptions,
): VisualMediaProviderClient {
  const apiKey = cleanString(options.apiKey);
  const modelId = cleanString(options.modelId) || DEFAULT_FAL_IMAGE_MODEL_ID;
  const fetchImpl = options.fetchImpl ?? fetch;

  return {
    async generateImage(input) {
      if (!apiKey) {
        throw new Error("Fal API key is not configured.");
      }

      const response = await fetchImpl(`https://fal.run/${modelId}`, {
        method: "POST",
        headers: {
          Authorization: `Key ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt: input.prompt,
          image_size: mapFalImageSize(input.aspectRatio),
          num_images: 1,
          output_format: "png",
          enable_safety_checker: true,
        }),
      });

      const text = await response.text();
      let payload: unknown;
      try {
        payload = text ? JSON.parse(text) : {};
      } catch {
        payload = { error: text };
      }

      if (!response.ok) {
        const reason = extractFalError(payload) || `HTTP ${response.status}`;
        throw new Error(`Fal image generation failed: ${sanitizeErrorReason(reason)}`);
      }

      const result = resolveFalImageResult(payload);
      if (!result.assetUrl && !result.localPath) {
        throw new Error("Fal image generation failed: response did not include an image URL.");
      }
      // Cache the remote asset locally so the X upload has stable bytes.
      let cachedPath: string | undefined;
      if (result.assetUrl) {
        cachedPath = await cacheFalAsset(result.assetUrl, `${Date.now()}`);
      }
      return {
        ...result,
        ...(cachedPath ? { localPath: cachedPath } : {}),
      };
    },
  };
}

export function resolveFalImageResult(
  payload: unknown,
): FalImageGenerationResult {
  if (!payload || typeof payload !== "object") return {};
  const value = payload as Record<string, unknown>;

  const image = firstObject(value.images) ?? objectValue(value.image) ?? value;
  const url = stringValue(image.url) || stringValue(image.url_path);
  const localPath = stringValue(image.localPath) || stringValue(image.path);
  const width = positiveNumberValue(image.width);
  const height = positiveNumberValue(image.height);

  return {
    ...(url ? { assetUrl: url } : {}),
    ...(localPath ? { localPath } : {}),
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
  };
}

function mapFalImageSize(
  aspectRatio: "landscape" | "square" | "portrait" | string,
): string {
  switch (aspectRatio) {
    case "square":
      return "square_hd";
    case "portrait":
      return "portrait_16_9";
    case "landscape":
    default:
      return "landscape_16_9";
  }
}

function parseMaxImagesPerRun(value: unknown): number {
  if (value === undefined || value === null || value === "") return 1;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 1;
  return Math.max(0, Math.floor(parsed));
}

function firstObject(value: unknown): Record<string, unknown> | undefined {
  if (!Array.isArray(value)) return undefined;
  return objectValue(value.find((entry) => entry && typeof entry === "object"));
}

function objectValue(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function positiveNumberValue(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

/**
 * Cache a remote Fal asset to a stable local path so the bytes survive the
 * X upload window (Fal CDN URLs are ephemeral and can 403 mid-upload).
 * Returns the local path; falls back to undefined if the download fails.
 */
export async function cacheFalAsset(
  url: string,
  receiptId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string | undefined> {
  try {
    const cacheDir = join(tmpdir(), "d0xeddev-fal-cache");
    if (!existsSync(cacheDir)) mkdirSync(cacheDir, { recursive: true });
    const res = await fetchImpl(url);
    if (!res.ok || !res.body) return undefined;
    const buf = Buffer.from(await res.arrayBuffer());
    const outPath = join(cacheDir, `${receiptId}.png`);
    writeFileSync(outPath, buf);
    return outPath;
  } catch {
    return undefined;
  }
}

function extractFalError(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const value = payload as Record<string, unknown>;
  return (
    stringValue(value.error) ||
    stringValue(value.message) ||
    stringValue(value.detail) ||
    stringValue(value.details)
  );
}

function sanitizeErrorReason(value: string): string {
  return value
    .replace(/\b(api[_\s-]?key|secret|token|bearer|password)\b[-_:=\s]*\S+/gi, "$1 [redacted]")
    .replace(/fal-[a-z0-9_-]+/gi, "fal-[redacted]")
    .replace(/https?:\/\/\S+/gi, "[redacted-url]")
    .slice(0, 240);
}

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}
