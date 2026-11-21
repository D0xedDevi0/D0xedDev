import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { resolve } from "path";
import {
  normalizePublicSocialPost,
  normalizeSocialFeedResponse,
  type PublicSocialPost,
} from "@/app/lib/public-status";

const POSTED_TWEETS_PATH = resolve(
  process.cwd(),
  "skills/social-engine/data/posted-tweets.json",
);

const INTERVAL_MINUTES = Number(process.env.SOCIAL_POST_INTERVAL_MINUTES ?? 60);

export async function GET() {
  const updatedAt = new Date().toISOString();
  let posts: unknown[] = [];
  let degradedReason: string | undefined;

  try {
    const raw = await readFile(POSTED_TWEETS_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      posts = parsed;
    } else {
      posts = [];
      degradedReason = "Social feed receipts have an unexpected shape.";
    }
  } catch {
    posts = [];
    degradedReason = "No local social receipt file was available.";
  }

  const recent: PublicSocialPost[] = posts
    .slice(-20)
    .reverse()
    .map(normalizePublicSocialPost);

  const now = Date.now();

  // Estimate next post time based on last post + interval
  let nextPostIn = `${INTERVAL_MINUTES}m`;
  if (recent.length > 0) {
    const lastPostedAt = new Date(recent[0].postedAt ?? "").getTime();
    if (Number.isFinite(lastPostedAt)) {
      const nextPostAt = lastPostedAt + INTERVAL_MINUTES * 60 * 1000;
      const diffMs = nextPostAt - now;
      if (diffMs > 0) {
        const diffMin = Math.round(diffMs / 60_000);
        nextPostIn =
          diffMin < 60 ? `${diffMin}m` : `${Math.round(diffMin / 60)}h`;
      } else {
        nextPostIn = "soon";
      }
    }
  }

  const payload = normalizeSocialFeedResponse(
    {
      status: degradedReason ? "degraded" : "ready",
      timestamp: updatedAt,
      posts: recent,
      stats: {
        totalPosted: posts.length,
        postingActive: true,
        nextPostIn,
        dryRunMode: process.env.SOCIAL_DRY_RUN !== "false",
      },
    },
    updatedAt,
    degradedReason,
  );

  return NextResponse.json({
    ...payload,
    source: "web-receipt-preview",
    postingModeConfirmed: false,
    notice: "Posting mode is not confirmed by this feed.",
  });
}
