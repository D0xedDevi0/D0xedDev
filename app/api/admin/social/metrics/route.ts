import { readFile } from "fs/promises";
import { resolve } from "path";
import { NextRequest, NextResponse } from "next/server";
import { verifyMessage } from "ethers";
import {
  buildLearningInsights,
  buildLearningReport,
  type PerformanceMemory,
} from "@/skills/social-engine/scripts/social-learning";

const SOCIAL_DATA_DIR = resolve(process.cwd(), "skills/social-engine/data");
const POSTED_TWEETS_PATH = resolve(SOCIAL_DATA_DIR, "posted-tweets.json");
const ENGAGEMENT_LOG_PATH = resolve(SOCIAL_DATA_DIR, "engagement-log.json");
const PERFORMANCE_MEMORY_PATH = resolve(
  SOCIAL_DATA_DIR,
  "performance-memory.json",
);
const WATCHLIST_PATH = resolve(SOCIAL_DATA_DIR, "watchlist.json");
const KILL_SWITCH_PATH = resolve(SOCIAL_DATA_DIR, "kill-switch.json");
const CIRCUIT_BREAKER_PATH = resolve(SOCIAL_DATA_DIR, "circuit-breaker.json");
const ADMIN_WALLET = (
  process.env.ADMIN_WALLET || "0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e"
).toLowerCase();

type JsonValue =
  | Record<string, unknown>
  | Array<Record<string, unknown>>
  | unknown;

async function readJsonFile<T extends JsonValue>(
  path: string,
  fallback: T,
): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf-8")) as T;
  } catch {
    return fallback;
  }
}

function asArray(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value)
    ? value.filter(
        (item): item is Record<string, unknown> =>
          Boolean(item) && typeof item === "object" && !Array.isArray(item),
      )
    : [];
}

function toTime(value: unknown) {
  const time = new Date(
    typeof value === "string" || typeof value === "number" ? value : 0,
  ).getTime();
  return Number.isFinite(time) ? time : 0;
}

function summarizeRecent(
  items: Array<Record<string, unknown>>,
  timestampKey: string,
  windowMs: number,
) {
  const cutoff = Date.now() - windowMs;
  return items.filter((item) => toTime(item[timestampKey]) >= cutoff);
}

function flattenWatchlistHandles(watchlist: Record<string, unknown>) {
  const lanes =
    watchlist.lanes &&
    typeof watchlist.lanes === "object" &&
    !Array.isArray(watchlist.lanes)
      ? (watchlist.lanes as Record<string, { handles?: unknown }>)
      : {};
  const handles = Object.values(lanes).flatMap((lane) =>
    Array.isArray(lane?.handles) ? lane.handles : [],
  );
  return Array.from(
    new Set(
      handles
        .map((handle) => String(handle).replace(/^@/, "").trim())
        .filter(Boolean),
    ),
  );
}

function engagementTypeCounts(log: Array<Record<string, unknown>>) {
  return log.reduce<Record<string, number>>((acc, entry) => {
    const type = typeof entry.type === "string" ? entry.type : "unknown";
    acc[type] = (acc[type] ?? 0) + 1;
    return acc;
  }, {});
}

function normalizeLearningMemory(
  value: Record<string, unknown>,
): PerformanceMemory {
  return {
    updatedAt:
      typeof value.updatedAt === "string"
        ? value.updatedAt
        : new Date().toISOString(),
    lastRefreshAt:
      typeof value.lastRefreshAt === "string" ? value.lastRefreshAt : null,
    lastLiveSyncAt:
      typeof value.lastLiveSyncAt === "string" ? value.lastLiveSyncAt : null,
    lastRefreshStatus: value.lastRefreshStatus === "live" ? "live" : "fallback",
    entries: Array.isArray(value.entries)
      ? (value.entries.filter(
          (entry): entry is PerformanceMemory["entries"][number] =>
            Boolean(entry) &&
            typeof entry === "object" &&
            !Array.isArray(entry),
        ) as PerformanceMemory["entries"])
      : [],
  };
}

function verifyAdmin(req: NextRequest) {
  const { searchParams, pathname } = new URL(req.url);
  const signature = searchParams.get("sig");
  const timestampRaw = searchParams.get("ts");
  const timestamp = Number(timestampRaw);

  if (!signature)
    return {
      ok: false,
      status: 401,
      message: '"sig" query param is required.',
    };
  if (!timestamp || Number.isNaN(timestamp))
    return { ok: false, status: 401, message: '"ts" query param is required.' };

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - timestamp) > 300) {
    return {
      ok: false,
      status: 401,
      message: "Timestamp out of allowed window (±5 min).",
    };
  }

  const message = `devio:admin:${pathname}:${timestamp}`;
  try {
    const recovered = verifyMessage(message, signature);
    if (recovered.toLowerCase() !== ADMIN_WALLET) {
      return {
        ok: false,
        status: 403,
        message: "Signature does not match admin wallet.",
      };
    }
  } catch {
    return { ok: false, status: 401, message: "Invalid signature." };
  }

  return { ok: true };
}

export async function GET(req: NextRequest) {
  const auth = verifyAdmin(req);
  if (!auth.ok) {
    return NextResponse.json(
      { status: "error", message: auth.message },
      { status: auth.status },
    );
  }

  try {
    const [
      postsRaw,
      engagementRaw,
      performanceMemory,
      watchlistRaw,
      killSwitch,
      circuitBreaker,
    ] = await Promise.all([
      readJsonFile<Array<Record<string, unknown>>>(POSTED_TWEETS_PATH, []),
      readJsonFile<Array<Record<string, unknown>>>(ENGAGEMENT_LOG_PATH, []),
      readJsonFile<Record<string, unknown>>(PERFORMANCE_MEMORY_PATH, {}),
      readJsonFile<Record<string, unknown>>(WATCHLIST_PATH, {}),
      readJsonFile<Record<string, unknown>>(KILL_SWITCH_PATH, {}),
      readJsonFile<Record<string, unknown>>(CIRCUIT_BREAKER_PATH, {}),
    ]);

    const posts = asArray(postsRaw);
    const engagementLog = asArray(engagementRaw);
    const watchlist =
      watchlistRaw &&
      typeof watchlistRaw === "object" &&
      !Array.isArray(watchlistRaw)
        ? watchlistRaw
        : {};
    const posts24h = summarizeRecent(posts, "postedAt", 24 * 60 * 60 * 1000);
    const posts7d = summarizeRecent(posts, "postedAt", 7 * 24 * 60 * 60 * 1000);
    const engagement24h = summarizeRecent(
      engagementLog,
      "timestamp",
      24 * 60 * 60 * 1000,
    );
    const engagement7d = summarizeRecent(
      engagementLog,
      "timestamp",
      7 * 24 * 60 * 60 * 1000,
    );
    const latestPosts = posts
      .slice()
      .sort((a, b) => toTime(b.postedAt) - toTime(a.postedAt))
      .slice(0, 10)
      .map((post) => ({
        tweetId: post.tweetId,
        text: post.text,
        style: post.style,
        platform: post.platform ?? "twitter",
        dryRun: Boolean(post.dryRun),
        postedAt: post.postedAt,
      }));
    const latestEngagement = engagementLog
      .slice()
      .sort((a, b) => toTime(b.timestamp) - toTime(a.timestamp))
      .slice(0, 10)
      .map((entry) => ({
        tweetId: entry.tweetId,
        type: entry.type,
        targetTweetId: entry.targetTweetId,
        replyText: entry.replyText,
        reason: entry.reason,
        timestamp: entry.timestamp,
      }));
    const learningMemory = normalizeLearningMemory(performanceMemory);
    const learningReport = buildLearningReport(
      learningMemory,
      buildLearningInsights(learningMemory),
    );

    return NextResponse.json({
      status: "success",
      data: {
        timestamp: new Date().toISOString(),
        social: {
          account: process.env.TWITTER_USERNAME
            ? `@${process.env.TWITTER_USERNAME.replace(/^@/, "")}`
            : "@D0xedDevi0",
          dryRun: process.env.SOCIAL_DRY_RUN !== "false",
          schedulerEnabled:
            process.env.SOCIAL_ENABLE_SCHEDULED_POSTS === "true",
          listenerEnabled:
            process.env.SOCIAL_ENABLE_MENTION_LISTENER !== "false",
          pollIntervalMinutes: Number(
            process.env.SOCIAL_MENTION_POLL_INTERVAL_MINUTES ?? 3,
          ),
        },
        posting: {
          total: posts.length,
          live: posts.filter((p) => !p.dryRun).length,
          dryRun: posts.filter((p) => p.dryRun).length,
          posts24h: posts24h.length,
          posts7d: posts7d.length,
          lastPostAt: posts.length ? (latestPosts[0]?.postedAt ?? null) : null,
          latest: latestPosts,
        },
        engagement: {
          total: engagementLog.length,
          last24h: engagement24h.length,
          last7d: engagement7d.length,
          byType: engagementTypeCounts(engagementLog),
          byType24h: engagementTypeCounts(engagement24h),
          latest: latestEngagement,
        },
        safety: { killSwitch, circuitBreaker },
        watchlist: {
          version:
            typeof watchlist.version === "number" ? watchlist.version : null,
          updatedAt:
            typeof watchlist.updatedAt === "string"
              ? watchlist.updatedAt
              : null,
          lanes: watchlist.lanes ?? {},
          handles: flattenWatchlistHandles(watchlist),
          engagementPolicy: watchlist.engagementPolicy ?? {},
        },
        learning: {
          memory: performanceMemory,
          report: learningReport,
        },
      },
    });
  } catch {
    return NextResponse.json(
      { status: "error", message: "Failed to fetch social metrics." },
      { status: 500 },
    );
  }
}
