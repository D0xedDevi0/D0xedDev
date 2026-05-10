import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { resolve } from "path";

const POSTED_TWEETS_PATH = resolve(
  process.cwd(),
  "skills/social-engine/data/posted-tweets.json",
);

const INTERVAL_MINUTES = Number(
  process.env.SOCIAL_POST_INTERVAL_MINUTES ?? 60,
);

export async function GET() {
  let posts: unknown[] = [];
  try {
    const raw = await readFile(POSTED_TWEETS_PATH, "utf-8");
    posts = JSON.parse(raw);
  } catch {
    posts = [];
  }

  const recent = (posts as Record<string, unknown>[])
    .slice(-20)
    .reverse()
    .map((post) => {
      const {
        learningPromptContext: _learningPromptContext,
        schedulePromptContext: _schedulePromptContext,
        ...safePost
      } = post;
      return safePost;
    });

  const now = Date.now();

  // Estimate next post time based on last post + interval
  let nextPostIn = `${INTERVAL_MINUTES}m`;
  if (recent.length > 0) {
    const lastPostedAt = new Date(
      (recent[0] as Record<string, unknown>).postedAt as string,
    ).getTime();
    const nextPostAt = lastPostedAt + INTERVAL_MINUTES * 60 * 1000;
    const diffMs = nextPostAt - now;
    if (diffMs > 0) {
      const diffMin = Math.round(diffMs / 60_000);
      nextPostIn = diffMin < 60 ? `${diffMin}m` : `${Math.round(diffMin / 60)}h`;
    } else {
      nextPostIn = "soon";
    }
  }

  return NextResponse.json({
    timestamp: new Date().toISOString(),
    posts: recent,
    stats: {
      totalPosted: posts.length,
      postingActive: true,
      nextPostIn,
      dryRunMode: process.env.SOCIAL_DRY_RUN !== "false",
    },
  });
}
