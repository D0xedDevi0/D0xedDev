import type { VisualMediaProviderClient } from "./visual-media-provider";

export const DEFAULT_FAL_IMAGE_MODEL_ID = "fal-ai/flux/schnell";
export const VISUAL_MEDIA_PROVIDER_APPROVAL = "APPROVE VISUAL GENERATION";

export interface FalVisualMediaRuntimeConfig {
  provider: "fal-ai";
  modelId: string;
  apiKeyConfigured: boolean;
  allowProviderCall: boolean;
  maxImagesPerRun: number;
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
      return result;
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
