import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildFalVisualMediaClient,
  buildFalVisualMediaRuntimeConfig,
  type FalVisualMediaRuntimeConfig,
} from "./fal-visual-media-client";
import { buildPlatformAttachmentMetadata, buildPlatformPostOptions, type PlatformPostOptions, type PlatformVisualMediaAttachment } from "./platform-router";
import { planVisualAttachment, type VisualPlatform } from "./visual-engine-plan";
import {
  maybeGenerateVisualMediaForContent,
  type SchedulerVisualMediaHandoffResult,
  type SchedulerVisualMediaProviderClient,
} from "./scheduler";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_RECEIPTS_PATH = resolve(
  __dirname,
  "../data/visual-media-assets.json",
);

export interface OneShotVisualMediaSmokeInput {
  text: string;
  style?: string;
  topic?: string;
  platform?: VisualPlatform | string;
}

export interface OneShotVisualMediaSmokeOptions {
  env?: NodeJS.ProcessEnv;
  receiptsPath?: string;
  client?: SchedulerVisualMediaProviderClient;
  now?: string | Date;
}

export interface OneShotVisualMediaSmokeResult
  extends SchedulerVisualMediaHandoffResult {
  runtimeConfig: FalVisualMediaRuntimeConfig;
  attachmentMetadata?: PlatformVisualMediaAttachment;
  platformPostOptions?: PlatformPostOptions;
}

export async function runOneShotVisualMediaSmoke(
  input: OneShotVisualMediaSmokeInput,
  options: OneShotVisualMediaSmokeOptions = {},
): Promise<OneShotVisualMediaSmokeResult> {
  const env = options.env ?? process.env;
  const runtimeConfig = buildFalVisualMediaRuntimeConfig(env);
  const client =
    options.client ??
    (runtimeConfig.allowProviderCall
      ? buildFalVisualMediaClient({
          apiKey: env.FAL_AI_API_KEY ?? "",
          modelId: runtimeConfig.modelId,
        })
      : undefined);

  const content = {
    text: input.text,
    style: (input.style ?? "alpha") as "alpha",
    topic: input.topic ?? "visual media smoke",
    generatedAt: normalizeNow(options.now),
    visualPlan: planVisualAttachment({
      text: input.text,
      style: input.style,
      topic: input.topic,
      platform: input.platform ?? "twitter",
      visualEngineEnabled: env.VISUAL_ENGINE_ENABLED === "true",
      falApiKeyConfigured: runtimeConfig.apiKeyConfigured,
      socialDryRun: env.SOCIAL_DRY_RUN !== "false",
    }),
  };

  const handoff = await maybeGenerateVisualMediaForContent(content, {
    receiptsPath: options.receiptsPath ?? DEFAULT_RECEIPTS_PATH,
    provider: runtimeConfig.provider,
    allowProviderCall: runtimeConfig.allowProviderCall,
    apiKeyConfigured: runtimeConfig.apiKeyConfigured,
    client,
    now: options.now,
    maxReceipts: 500,
  });
  const reason = handoff.reason?.trim().length
    ? runtimeConfig.reason
      ? `${handoff.reason} ${runtimeConfig.reason}`
      : handoff.reason
    : runtimeConfig.reason;

  const attachmentMetadata = handoff.receipt
    ? buildPlatformAttachmentMetadata(handoff.receipt)
    : undefined;
  const platformPostOptions = handoff.receipt
    ? buildPlatformPostOptions({ visualMediaReceipt: handoff.receipt })
    : undefined;

  return {
    ...handoff,
    ...(reason ? { reason } : {}),
    runtimeConfig,
    ...(attachmentMetadata ? { attachmentMetadata } : {}),
    ...(platformPostOptions ? { platformPostOptions } : {}),
  };
}

export async function runCli(): Promise<void> {
  const text =
    process.argv.slice(2).join(" ").trim() ||
    "GM Base builders — D0xedDev visual engine smoke test, receipt-first and upload-disabled.";
  const result = await runOneShotVisualMediaSmoke({
    text,
    style: process.env.VISUAL_MEDIA_SMOKE_STYLE || "cinematic builder alpha",
    topic: process.env.VISUAL_MEDIA_SMOKE_TOPIC || "D0xedDev visual rails",
    platform: process.env.VISUAL_MEDIA_SMOKE_PLATFORM || "twitter",
  });

  const summary = {
    status: result.status,
    reason: result.reason,
    provider: result.runtimeConfig.provider,
    modelId: result.runtimeConfig.modelId,
    allowProviderCall: result.runtimeConfig.allowProviderCall,
    apiKeyConfigured: result.runtimeConfig.apiKeyConfigured,
    receipt: result.receipt
      ? {
          id: result.receipt.id,
          status: result.receipt.status,
          provider: result.receipt.provider,
          assetUrl: result.receipt.assetUrl,
          localPath: result.receipt.localPath,
          reason: result.receipt.reason,
        }
      : undefined,
    attachment: result.attachmentMetadata
      ? {
          ready: result.attachmentMetadata.ready,
          uploadEnabled: result.attachmentMetadata.uploadEnabled,
          receiptId: result.attachmentMetadata.receiptId,
        }
      : undefined,
  };

  console.log(JSON.stringify(summary, null, 2));
}

function normalizeNow(value: string | Date | undefined): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value.trim()) return value.trim();
  return new Date().toISOString();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runCli().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
