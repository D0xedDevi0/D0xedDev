import type { VisualAttachmentPlan } from "./visual-engine-plan";

export type VisualMediaGenerationStatus =
  | "skipped"
  | "planned"
  | "blocked"
  | "generated"
  | "failed";

export interface VisualMediaGenerationResult {
  status: VisualMediaGenerationStatus;
  provider: string;
  prompt?: string;
  assetUrl?: string;
  localPath?: string;
  width?: number;
  height?: number;
  reason?: string;
}

export interface VisualMediaProviderClient {
  generateImage(input: {
    prompt: string;
    aspectRatio: "landscape" | "square" | "portrait" | string;
  }): Promise<{
    assetUrl?: string;
    localPath?: string;
    width?: number;
    height?: number;
  }>;
}

export interface GenerateVisualMediaOptions {
  provider?: string;
  allowProviderCall?: boolean;
  apiKeyConfigured?: boolean;
  client?: VisualMediaProviderClient;
}

export async function generateVisualMedia(
  plan: VisualAttachmentPlan,
  options: GenerateVisualMediaOptions = {},
): Promise<VisualMediaGenerationResult> {
  const provider = cleanString(options.provider) || "visual-provider";

  if (plan.mode === "disabled" || !plan.shouldGenerate) {
    if (plan.mode === "dry-run" && plan.prompt) {
      return {
        status: "planned",
        provider,
        prompt: plan.prompt,
        reason: plan.reason,
      };
    }

    return {
      status: "skipped",
      provider,
      reason: plan.reason || "Visual generation is disabled.",
    };
  }

  if (!plan.prompt) {
    return {
      status: "blocked",
      provider,
      reason: "Visual plan is missing a prompt.",
    };
  }

  if (!options.apiKeyConfigured) {
    return {
      status: "blocked",
      provider,
      prompt: plan.prompt,
      reason: "Provider API key is not configured.",
    };
  }

  if (options.allowProviderCall !== true) {
    return {
      status: "blocked",
      provider,
      prompt: plan.prompt,
      reason: "Provider call is not allowed by runtime gates.",
    };
  }

  if (!options.client) {
    return {
      status: "blocked",
      provider,
      prompt: plan.prompt,
      reason: "No visual media provider client is configured.",
    };
  }

  try {
    const generated = await options.client.generateImage({
      prompt: plan.prompt,
      aspectRatio: plan.aspectRatio ?? "landscape",
    });

    const assetUrl = cleanString(generated.assetUrl);
    const localPath = cleanString(generated.localPath);
    if (!assetUrl && !localPath) {
      return {
        status: "failed",
        provider,
        prompt: plan.prompt,
        reason: "Provider did not return an asset URL or local path.",
      };
    }

    return {
      status: "generated",
      provider,
      prompt: plan.prompt,
      ...(assetUrl ? { assetUrl } : {}),
      ...(localPath ? { localPath } : {}),
      ...(isPositiveNumber(generated.width) ? { width: generated.width } : {}),
      ...(isPositiveNumber(generated.height) ? { height: generated.height } : {}),
    };
  } catch (err) {
    return {
      status: "failed",
      provider,
      prompt: plan.prompt,
      reason: sanitizeErrorReason(err),
    };
  }
}

function sanitizeErrorReason(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw
    .replace(/\b(api[_\s-]?key|secret|token|bearer|password)\b[-_:=\s]*\S+/gi, "$1 [redacted]")
    .replace(/https?:\/\/\S+/gi, "[redacted-url]")
    .slice(0, 240);
}

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}
