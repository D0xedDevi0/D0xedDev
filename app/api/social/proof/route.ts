import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { resolve } from "path";
import {
  buildPublicVisualMediaStatus,
  normalizePublicSocialProofResponse,
} from "@/app/lib/public-status";
import {
  readReplyQueue,
  resolveReplyQueuePath,
  summarizeReplyQueue,
  summarizeReplyQueueReviewPosture,
} from "@/app/api/admin/social/queue-model";

function getSocialProofDataPaths() {
  const dataRoot = resolve(process.cwd(), "skills/social-engine/data");
  return {
    replyQueue: resolveReplyQueuePath(),
    visualMediaAssets: resolve(dataRoot, "visual-media-assets.json"),
    liveWindowReceipts: resolve(dataRoot, "live-window-receipts.json"),
  };
}

interface LiveWindowPublicSummary {
  receipts: number;
  boundedStops: number;
  latestEvent?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getReceiptArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (isRecord(value) && Array.isArray(value.receipts)) return value.receipts;
  return [];
}

async function readLiveWindowPublicSummary(
  path: string,
): Promise<LiveWindowPublicSummary> {
  try {
    const parsed = JSON.parse(await readFile(path, "utf-8"));
    const receipts = getReceiptArray(parsed).filter(isRecord);
    const latest = receipts[0];
    return {
      receipts: receipts.length,
      boundedStops: receipts.filter(
        (receipt) => receipt.event === "bounded_runtime_reached",
      ).length,
      ...(typeof latest?.event === "string"
        ? { latestEvent: latest.event }
        : {}),
    };
  } catch {
    return { receipts: 0, boundedStops: 0 };
  }
}

export async function GET() {
  const paths = getSocialProofDataPaths();
  const updatedAt = new Date().toISOString();
  const replyQueue = await readReplyQueue(paths.replyQueue);
  const summary = summarizeReplyQueue(replyQueue);
  const reviewPosture = summarizeReplyQueueReviewPosture(replyQueue);
  const visualMedia = await buildPublicVisualMediaStatus(
    paths.visualMediaAssets,
    {
      visualEngineEnabled: process.env.VISUAL_ENGINE_ENABLED === "true",
    },
  );
  const liveWindow = await readLiveWindowPublicSummary(
    paths.liveWindowReceipts,
  );

  const payload = normalizePublicSocialProofResponse(
    {
      status: "ready",
      queue: {
        pending: summary.pending,
        mediaReview: reviewPosture.mediaReview,
        linkAnalysisRequired: reviewPosture.linkAnalysisRequired,
        humanReview: reviewPosture.humanReview,
        approved: summary.approved,
        blocked: summary.rejected + summary.unsafe,
      },
      visualMedia,
      liveWindow,
    },
    updatedAt,
  );

  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": "public, max-age=30, stale-while-revalidate=120",
    },
  });
}
