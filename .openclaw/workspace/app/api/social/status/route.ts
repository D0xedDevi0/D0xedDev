import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { resolve } from "path";

const POSTED_TWEETS_PATH = resolve(
  process.cwd(),
  "skills/social-engine/data/posted-tweets.json",
);

export async function GET() {
  let posts: Record<string, unknown>[] = [];
  try {
    const raw = await readFile(POSTED_TWEETS_PATH, "utf-8");
    posts = JSON.parse(raw);
  } catch {
    posts = [];
  }

  const dryRun = process.env.SOCIAL_DRY_RUN !== "false";
  const twitterConnected = Boolean(
    process.env.TWITTER_API_KEY &&
      process.env.TWITTER_API_SECRET &&
      process.env.TWITTER_ACCESS_TOKEN &&
      process.env.TWITTER_ACCESS_SECRET,
  );

  const lastPost =
    posts.length > 0
      ? (posts[posts.length - 1].postedAt as string)
      : null;

  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const postCount24h = posts.filter((p) => {
    const t = new Date(p.postedAt as string).getTime();
    return t >= oneDayAgo;
  }).length;

  const status = !twitterConnected
    ? "offline"
    : dryRun
      ? "dry-run"
      : "active";

  return NextResponse.json({
    status,
    lastPost,
    postCount24h,
    mentionCount24h: 0,
    schedulerInterval: Number(process.env.SOCIAL_POST_INTERVAL_MINUTES ?? 60),
    twitterConnected,
  });
}
