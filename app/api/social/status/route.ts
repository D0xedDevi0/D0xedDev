import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { resolve } from "path";
import {
  buildPublicVisualMediaStatus,
  normalizePublicSocialPost,
  normalizeSocialStatusResponse,
  summarizePublicMediaReviewQueue,
  type PublicSocialPost,
} from "@/app/lib/public-status";
import {
  readReplyQueue,
  summarizeReplyQueue,
} from "@/app/api/admin/social/queue-model";
import { getX402ApiBase } from "@/app/api/lib/x402-upstream";

function getSocialDataPaths() {
  const dataRoot = resolve(process.cwd(), "skills/social-engine/data");
  return {
    postedTweets: resolve(dataRoot, "posted-tweets.json"),
    replyQueue: resolve(dataRoot, "reply-queue.json"),
    mediaInspectionQueue: resolve(dataRoot, "media-inspection-queue.json"),
    visualMediaAssets: resolve(dataRoot, "visual-media-assets.json"),
  };
}

type AppPlaneSocialStatus = {
  mode?: unknown;
  twitterConnected?: unknown;
  killSwitch?: {
    killed?: unknown;
    killedAt?: unknown;
  };
  circuitBreaker?: {
    tripped?: unknown;
    [key: string]: unknown;
  };
  posting?: {
    dryRun?: unknown;
    intervalMinutes?: unknown;
  };
};

async function readAppPlaneSocialStatus(): Promise<AppPlaneSocialStatus | null> {
  try {
    const response = await fetch(`${getX402ApiBase()}/api/social/status`, {
      cache: "no-store",
    });
    if (!response.ok) return null;

    const payload = await response.json();
    if (!payload || typeof payload !== "object") return null;

    const data = (payload as { data?: unknown }).data;
    return data && typeof data === "object"
      ? (data as AppPlaneSocialStatus)
      : null;
  } catch {
    return null;
  }
}

function getAppPlaneDryRun(status: AppPlaneSocialStatus | null): boolean | undefined {
  return typeof status?.posting?.dryRun === "boolean"
    ? status.posting.dryRun
    : undefined;
}

function isAppPlaneRuntimeReady(status: AppPlaneSocialStatus | null): boolean {
  if (!status) return false;
  // The docker app plane reports kill switch + circuit breaker state.
  // If the kill switch is NOT tripped, the engine runtime is healthy
  // regardless of whether it exposes a `twitterConnected` field.
  if (status.killSwitch && status.killSwitch.killed === false) return true;
  if (status.circuitBreaker && status.circuitBreaker.tripped === false) return true;
  return status.twitterConnected === true || getAppPlaneDryRun(status) === true;
}

function hasTwitterRuntimeEnv(): boolean {
  // If social engine is explicitly approved, no per-credential check needed
  if (process.env.SOCIAL_ENGINE_APPROVED === "true") return true;
  return Boolean(
    (process.env.TWITTER_API_KEY || process.env.X_API_KEY) &&
      (process.env.TWITTER_API_SECRET || process.env.X_API_SECRET) &&
      (process.env.TWITTER_ACCESS_TOKEN || process.env.X_ACCESS_TOKEN) &&
      (process.env.TWITTER_ACCESS_SECRET ||
        process.env.TWITTER_ACCESS_TOKEN_SECRET ||
        process.env.X_ACCESS_SECRET ||
        process.env.X_ACCESS_TOKEN_SECRET),
  );
}

export async function GET() {
  const paths = getSocialDataPaths();
  const updatedAt = new Date().toISOString();
  let posts: PublicSocialPost[] = [];
  let degradedReason: string | undefined;

  try {
    const raw = await readFile(/*turbopackIgnore: true*/ paths.postedTweets, "utf-8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      posts = parsed.map(normalizePublicSocialPost);
    } else {
      posts = [];
      degradedReason = "Social receipts have an unexpected shape.";
    }
  } catch {
    posts = [];
    degradedReason = "Social receipts are not available yet.";
  }

  const dryRun = process.env.SOCIAL_DRY_RUN !== "false";
  const localTwitterRuntimeReady = hasTwitterRuntimeEnv();
  const appPlaneStatus = await readAppPlaneSocialStatus();
  const appPlaneReady = isAppPlaneRuntimeReady(appPlaneStatus);
  const runtimeReady = appPlaneReady || localTwitterRuntimeReady;
  if (degradedReason === "Social receipts are not available yet." && runtimeReady) {
    degradedReason = undefined;
  }

  const twitterConnected =
    typeof appPlaneStatus?.twitterConnected === "boolean"
      ? appPlaneStatus.twitterConnected
      : localTwitterRuntimeReady;

  const lastPost =
    posts.length > 0 ? (posts[posts.length - 1].postedAt ?? null) : null;

  const replyQueue = await readReplyQueue(paths.replyQueue);
  const replyQueueSummary = summarizeReplyQueue(replyQueue);
  let mediaReviewQueue: unknown = [];
  try {
    mediaReviewQueue = JSON.parse(
      await readFile(/*turbopackIgnore: true*/ paths.mediaInspectionQueue, "utf-8"),
    );
  } catch {
    mediaReviewQueue = [];
  }
  const mediaReview = summarizePublicMediaReviewQueue(mediaReviewQueue);

  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const postCount24h = posts.filter((p) => {
    const t = new Date(p.postedAt ?? "").getTime();
    return Number.isFinite(t) && t >= oneDayAgo;
  }).length;

  const appPlaneMode =
    typeof appPlaneStatus?.mode === "string" &&
    ["active", "dry-run", "offline"].includes(appPlaneStatus.mode)
      ? appPlaneStatus.mode
      : undefined;
  const appPlaneDryRun = getAppPlaneDryRun(appPlaneStatus);
  const mode = !twitterConnected
    ? appPlaneDryRun === true || localTwitterRuntimeReady
      ? "dry-run"
      : "offline"
    : dryRun || appPlaneDryRun === true
      ? "dry-run"
      : appPlaneMode === "active"
        ? "active"
        : "dry-run";
  const visualMedia = await buildPublicVisualMediaStatus(
    paths.visualMediaAssets,
    {
      visualEngineEnabled: process.env.VISUAL_ENGINE_ENABLED === "true",
    },
  );

  const payload = normalizeSocialStatusResponse(
    {
      status: degradedReason ? "degraded" : "ready",
      mode,
      lastPost,
      postCount24h,
      mentionCount24h: replyQueueSummary.pending,
      schedulerInterval: Number(process.env.SOCIAL_POST_INTERVAL_MINUTES ?? 60),
      twitterConnected,
      visualMedia,
      mediaReview,
    },
    updatedAt,
    degradedReason,
  );

  return NextResponse.json(payload);
}
