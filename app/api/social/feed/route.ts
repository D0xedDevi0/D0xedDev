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

  const payload = normalizeSocialFeedResponse(
    {
      status: degradedReason ? "degraded" : "ready",
      timestamp: updatedAt,
      posts: recent,
      stats: {
        totalPosted: posts.length,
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
