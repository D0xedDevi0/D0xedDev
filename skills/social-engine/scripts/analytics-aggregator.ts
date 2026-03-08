/**
 * Social Engine — Analytics Aggregator
 *
 * Pulls engagement metrics from all connected platforms (Twitter impressions,
 * Farcaster reactions, Moltbook views), aggregates them into a unified object,
 * and persists historical snapshots to the Prisma database (SocialMetrics model).
 *
 * Can be invoked:
 *   - On-demand: npx tsx skills/social-engine/scripts/analytics-aggregator.ts
 *   - By the PM2 social-analytics cron (every 6 hours)
 *   - By the x402-gated GET /api/social/analytics endpoint in devio-x402-server
 *
 * Required env vars:
 *   DATABASE_URL              — PostgreSQL connection string (Prisma)
 *   TWITTER_BEARER_TOKEN      — Read-only Twitter API v2 bearer token
 *   FARCASTER_API_KEY         — Neynar API key
 *   FARCASTER_FID             — Farcaster FID to fetch analytics for
 *   MOLTBOOK_API_KEY          — Moltbook bearer token
 *   MOLTBOOK_WALLET           — Wallet address for Moltbook profile fetch
 *   SOCIAL_DRY_RUN            — 'false' to hit live APIs (default: true)
 */

import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { config } from "dotenv";

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, "../../../.env") });

// ─── Types ────────────────────────────────────────────────────────────────────

export interface PlatformMetrics {
  platform: "twitter" | "farcaster" | "moltbook";
  fetched: boolean;
  /** Total impressions / views on the platform */
  impressions: number;
  /** Total likes / hearts */
  likes: number;
  /** Total shares / recasts / reposts */
  shares: number;
  /** Total reply / comment count */
  comments: number;
  /** Number of posts / casts inspected */
  postsInspected: number;
  error?: string;
}

export interface AggregatedAnalytics {
  collectedAt: string;
  dryRun: boolean;
  platforms: PlatformMetrics[];
  totals: {
    impressions: number;
    likes: number;
    shares: number;
    comments: number;
    engagementRate: number;
  };
}

// ─── Platform fetchers ────────────────────────────────────────────────────────

async function fetchTwitterMetrics(): Promise<PlatformMetrics> {
  const bearer = process.env.TWITTER_BEARER_TOKEN;
  const userId = process.env.TWITTER_USER_ID;

  if (!bearer || !userId) {
    return {
      platform: "twitter",
      fetched: false,
      impressions: 0,
      likes: 0,
      shares: 0,
      comments: 0,
      postsInspected: 0,
      error: "TWITTER_BEARER_TOKEN or TWITTER_USER_ID not set",
    };
  }

  try {
    const res = await fetch(
      `https://api.twitter.com/2/users/${encodeURIComponent(userId)}/tweets` +
        `?max_results=10&tweet.fields=public_metrics`,
      {
        headers: { Authorization: `Bearer ${bearer}` },
      },
    );

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Twitter API ${res.status}: ${body}`);
    }

    const data = (await res.json()) as {
      data?: Array<{
        public_metrics: {
          impression_count: number;
          like_count: number;
          retweet_count: number;
          reply_count: number;
        };
      }>;
    };

    const tweets = data.data ?? [];
    const impressions = tweets.reduce(
      (s, t) => s + (t.public_metrics?.impression_count ?? 0),
      0,
    );
    const likes = tweets.reduce(
      (s, t) => s + (t.public_metrics?.like_count ?? 0),
      0,
    );
    const shares = tweets.reduce(
      (s, t) => s + (t.public_metrics?.retweet_count ?? 0),
      0,
    );
    const comments = tweets.reduce(
      (s, t) => s + (t.public_metrics?.reply_count ?? 0),
      0,
    );

    return {
      platform: "twitter",
      fetched: true,
      impressions,
      likes,
      shares,
      comments,
      postsInspected: tweets.length,
    };
  } catch (err) {
    console.error(
      "[analytics-aggregator] Twitter fetch error:",
      (err as Error).message,
    );
    return {
      platform: "twitter",
      fetched: false,
      impressions: 0,
      likes: 0,
      shares: 0,
      comments: 0,
      postsInspected: 0,
      error: (err as Error).message,
    };
  }
}

async function fetchFarcasterMetrics(): Promise<PlatformMetrics> {
  const apiKey = process.env.FARCASTER_API_KEY;
  const fid = process.env.FARCASTER_FID;

  if (!apiKey || !fid) {
    return {
      platform: "farcaster",
      fetched: false,
      impressions: 0,
      likes: 0,
      shares: 0,
      comments: 0,
      postsInspected: 0,
      error: "FARCASTER_API_KEY or FARCASTER_FID not set",
    };
  }

  try {
    const res = await fetch(
      `https://api.neynar.com/v2/farcaster/feed/user/casts?fid=${encodeURIComponent(fid)}&limit=10&include_replies=false`,
      {
        headers: { "Content-Type": "application/json", "x-api-key": apiKey },
      },
    );

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Neynar API ${res.status}: ${body}`);
    }

    const data = (await res.json()) as {
      casts?: Array<{
        reactions: { likes_count: number; recasts_count: number };
        replies: { count: number };
      }>;
    };

    const casts = data.casts ?? [];
    const likes = casts.reduce(
      (s, c) => s + (c.reactions?.likes_count ?? 0),
      0,
    );
    const shares = casts.reduce(
      (s, c) => s + (c.reactions?.recasts_count ?? 0),
      0,
    );
    const comments = casts.reduce((s, c) => s + (c.replies?.count ?? 0), 0);
    // Farcaster's Neynar feed endpoint does not return raw view/impression counts.
    // We approximate impressions as: likes + (recasts × 3).
    // The ×3 multiplier reflects that each recast typically reaches ~3× as many
    // unique users as a like, based on common social-network fanout estimates.
    // Replace with actual impression data if Neynar exposes that field in future.
    const impressions = likes + shares * 3;

    return {
      platform: "farcaster",
      fetched: true,
      impressions,
      likes,
      shares,
      comments,
      postsInspected: casts.length,
    };
  } catch (err) {
    console.error(
      "[analytics-aggregator] Farcaster fetch error:",
      (err as Error).message,
    );
    return {
      platform: "farcaster",
      fetched: false,
      impressions: 0,
      likes: 0,
      shares: 0,
      comments: 0,
      postsInspected: 0,
      error: (err as Error).message,
    };
  }
}

async function fetchMoltbookMetrics(): Promise<PlatformMetrics> {
  const apiKey = process.env.MOLTBOOK_API_KEY;
  const wallet = process.env.MOLTBOOK_WALLET;
  const apiUrl = process.env.MOLTBOOK_API_URL ?? "https://api.moltbook.com/v1";

  if (!apiKey) {
    return {
      platform: "moltbook",
      fetched: false,
      impressions: 0,
      likes: 0,
      shares: 0,
      comments: 0,
      postsInspected: 0,
      error: "MOLTBOOK_API_KEY not set",
    };
  }

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };

  try {
    const feedRes = await fetch(`${apiUrl}/feed?limit=10`, { headers });

    if (!feedRes.ok) {
      const body = await feedRes.text();
      throw new Error(`Moltbook API ${feedRes.status}: ${body}`);
    }

    const feedData = (await feedRes.json()) as {
      posts?: Array<{
        engagement: {
          likes: number;
          shares: number;
          comments: number;
          views?: number;
        };
      }>;
    };

    const posts = feedData.posts ?? [];
    const likes = posts.reduce((s, p) => s + (p.engagement?.likes ?? 0), 0);
    const shares = posts.reduce((s, p) => s + (p.engagement?.shares ?? 0), 0);
    const comments = posts.reduce(
      (s, p) => s + (p.engagement?.comments ?? 0),
      0,
    );
    const impressions = posts.reduce(
      (s, p) => s + (p.engagement?.views ?? 0),
      0,
    );

    // Fetch profile post count if wallet is available (informational only)
    if (wallet) {
      try {
        await fetch(`${apiUrl}/profiles/${encodeURIComponent(wallet)}`, {
          headers,
        });
      } catch {
        // Non-fatal — profile stats are supplementary
      }
    }

    return {
      platform: "moltbook",
      fetched: true,
      impressions,
      likes,
      shares,
      comments,
      postsInspected: posts.length,
    };
  } catch (err) {
    console.error(
      "[analytics-aggregator] Moltbook fetch error:",
      (err as Error).message,
    );
    return {
      platform: "moltbook",
      fetched: false,
      impressions: 0,
      likes: 0,
      shares: 0,
      comments: 0,
      postsInspected: 0,
      error: (err as Error).message,
    };
  }
}

// ─── Aggregator ───────────────────────────────────────────────────────────────

/**
 * Aggregate engagement metrics from all connected platforms.
 * In dry-run mode, skips live API calls and returns stub zeros.
 */
export async function aggregateAnalytics(): Promise<AggregatedAnalytics> {
  const dryRun = process.env.SOCIAL_DRY_RUN !== "false";
  const collectedAt = new Date().toISOString();

  let platforms: PlatformMetrics[];

  if (dryRun) {
    console.log("[analytics-aggregator] DRY_RUN — skipping live API calls");
    platforms = (["twitter", "farcaster", "moltbook"] as const).map(
      (platform) => ({
        platform,
        fetched: false,
        impressions: 0,
        likes: 0,
        shares: 0,
        comments: 0,
        postsInspected: 0,
        error: "dry-run",
      }),
    );
  } else {
    platforms = await Promise.all([
      fetchTwitterMetrics(),
      fetchFarcasterMetrics(),
      fetchMoltbookMetrics(),
    ]);
  }

  const totals = platforms.reduce(
    (acc, p) => ({
      impressions: acc.impressions + p.impressions,
      likes: acc.likes + p.likes,
      shares: acc.shares + p.shares,
      comments: acc.comments + p.comments,
      engagementRate: 0,
    }),
    { impressions: 0, likes: 0, shares: 0, comments: 0, engagementRate: 0 },
  );

  // Engagement rate = (likes + shares + comments) / impressions (guard zero)
  totals.engagementRate =
    totals.impressions > 0
      ? Math.round(
          ((totals.likes + totals.shares + totals.comments) /
            totals.impressions) *
            10000,
        ) / 100
      : 0;

  return { collectedAt, dryRun, platforms, totals };
}

// ─── Prisma persistence ───────────────────────────────────────────────────────

/**
 * Persist an analytics snapshot to the database.
 * Silently skips if DATABASE_URL is not configured.
 */
export async function persistAnalytics(
  analytics: AggregatedAnalytics,
): Promise<void> {
  if (!process.env.DATABASE_URL) {
    console.warn(
      "[analytics-aggregator] DATABASE_URL not set — skipping persistence",
    );
    return;
  }

  try {
    const { PrismaClient } = await import("@prisma/client");
    const prisma = new PrismaClient();

    try {
      // The SocialMetrics model is defined in the Prisma schema but the generated
      // client types are only available after `prisma generate`. We use an explicit
      // cast here so this file remains importable before the first migration runs.
      await (
        prisma as unknown as {
          socialMetrics: {
            create: (args: {
              data: Record<string, unknown>;
            }) => Promise<unknown>;
          };
        }
      ).socialMetrics.create({
        data: {
          collected_at: new Date(analytics.collectedAt),
          dry_run: analytics.dryRun,
          twitter_impressions:
            analytics.platforms.find((p) => p.platform === "twitter")
              ?.impressions ?? 0,
          twitter_likes:
            analytics.platforms.find((p) => p.platform === "twitter")?.likes ??
            0,
          twitter_shares:
            analytics.platforms.find((p) => p.platform === "twitter")?.shares ??
            0,
          farcaster_likes:
            analytics.platforms.find((p) => p.platform === "farcaster")
              ?.likes ?? 0,
          farcaster_recasts:
            analytics.platforms.find((p) => p.platform === "farcaster")
              ?.shares ?? 0,
          moltbook_views:
            analytics.platforms.find((p) => p.platform === "moltbook")
              ?.impressions ?? 0,
          moltbook_likes:
            analytics.platforms.find((p) => p.platform === "moltbook")?.likes ??
            0,
          total_impressions: analytics.totals.impressions,
          total_likes: analytics.totals.likes,
          total_shares: analytics.totals.shares,
          total_comments: analytics.totals.comments,
          engagement_rate: analytics.totals.engagementRate,
          raw_payload: analytics as unknown as Record<string, unknown>,
        },
      });
      console.log(
        `[analytics-aggregator] Persisted snapshot at ${analytics.collectedAt}`,
      );
    } finally {
      await prisma.$disconnect();
    }
  } catch (err) {
    console.error(
      "[analytics-aggregator] DB persistence error:",
      (err as Error).message,
    );
    // Non-fatal — analytics still returned to caller
  }
}

// ─── CLI entrypoint ───────────────────────────────────────────────────────────

async function main(): Promise<void> {
  console.log("[analytics-aggregator] Collecting social metrics...");

  const analytics = await aggregateAnalytics();
  await persistAnalytics(analytics);

  console.log(
    "\n── Aggregated Social Analytics ──────────────────────────────",
  );
  console.log(`  Collected : ${analytics.collectedAt}`);
  console.log(`  Dry-run   : ${analytics.dryRun}`);
  console.log("");
  for (const p of analytics.platforms) {
    const status = p.fetched ? "✅" : "⚠️ ";
    console.log(
      `  ${status} ${p.platform.padEnd(10)} — impressions: ${p.impressions}, likes: ${p.likes}, shares: ${p.shares}${p.error ? `  [${p.error}]` : ""}`,
    );
  }
  console.log("");
  console.log(
    `  Totals    — impressions: ${analytics.totals.impressions}, likes: ${analytics.totals.likes}, engagement: ${analytics.totals.engagementRate}%`,
  );
  console.log(
    "─────────────────────────────────────────────────────────────\n",
  );
}

// Run when invoked directly
const isMain =
  process.argv[1]?.endsWith("analytics-aggregator.ts") ||
  process.argv[1]?.endsWith("analytics-aggregator.js");
if (isMain) {
  main().catch((err) => {
    console.error("[analytics-aggregator] Fatal:", err.message);
    process.exit(1);
  });
}
