import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { resolve } from "path";
import {
  buildPublicVisualMediaStatus,
  normalizePublicSocialPost,
  normalizeSocialStatusResponse,
  type PublicSocialPost,
} from "@/app/lib/public-status";
import {
  readReplyQueue,
  summarizeReplyQueue,
} from "@/app/api/admin/social/queue-model";

const POSTED_TWEETS_PATH = resolve(
  process.cwd(),
  "skills/social-engine/data/posted-tweets.json",
);
const REPLY_QUEUE_PATH = resolve(
  process.cwd(),
  "skills/social-engine/data/reply-queue.json",
);
const VISUAL_MEDIA_ASSETS_PATH = resolve(
  process.cwd(),
  "skills/social-engine/data/visual-media-assets.json",
);

export async function GET() {
  const updatedAt = new Date().toISOString();
  let posts: PublicSocialPost[] = [];
  let degradedReason: string | undefined;

  try {
    const raw = await readFile(POSTED_TWEETS_PATH, "utf-8");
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
  const twitterConnected = Boolean(
    (process.env.TWITTER_API_KEY || process.env.X_API_KEY) &&
    (process.env.TWITTER_API_SECRET || process.env.X_API_SECRET) &&
    (process.env.TWITTER_ACCESS_TOKEN || process.env.X_ACCESS_TOKEN) &&
    (process.env.TWITTER_ACCESS_SECRET ||
      process.env.TWITTER_ACCESS_TOKEN_SECRET ||
      process.env.X_ACCESS_SECRET ||
      process.env.X_ACCESS_TOKEN_SECRET),
  );

  const lastPost =
    posts.length > 0 ? (posts[posts.length - 1].postedAt ?? null) : null;

  const replyQueue = await readReplyQueue(REPLY_QUEUE_PATH);
  const replyQueueSummary = summarizeReplyQueue(replyQueue);

  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const postCount24h = posts.filter((p) => {
    const t = new Date(p.postedAt ?? "").getTime();
    return Number.isFinite(t) && t >= oneDayAgo;
  }).length;

  const mode = !twitterConnected ? "offline" : dryRun ? "dry-run" : "active";
  const visualMedia = await buildPublicVisualMediaStatus(
    VISUAL_MEDIA_ASSETS_PATH,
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
    },
    updatedAt,
    degradedReason,
  );

  return NextResponse.json(payload);
}
