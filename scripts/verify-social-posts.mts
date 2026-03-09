/**
 * scripts/verify-social-posts.mts
 *
 * Cross-platform post verification script.
 * Checks the last N posts on each connected platform, verifies content was
 * actually posted (not just dry-run logged), and reports platform errors or
 * rate-limit issues.
 *
 * Usage:
 *   npx tsx scripts/verify-social-posts.mts [--last <N>] [--platform <name>]
 *
 * Options:
 *   --last <N>          Number of recent posts to inspect per platform (default: 5)
 *   --platform <name>   Restrict to a single platform: twitter | farcaster | moltbook
 *
 * Can also be called from validate-deploy.sh:
 *   npx tsx scripts/verify-social-posts.mts --last 3
 *
 * Required env vars (subset, by platform):
 *   TWITTER_BEARER_TOKEN, TWITTER_USER_ID
 *   FARCASTER_API_KEY, FARCASTER_FID
 *   MOLTBOOK_API_KEY
 *   SOCIAL_DRY_RUN — must be 'false' to verify live posts
 */

import "dotenv/config";
import { readFile } from "fs/promises";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// ─── CLI args ─────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const lastIdx = args.indexOf("--last");
const platformIdx = args.indexOf("--platform");
const N = lastIdx !== -1 ? Number(args[lastIdx + 1] ?? 5) : 5;
const singlePlatform = platformIdx !== -1 ? args[platformIdx + 1] : undefined;

// ─── Types ────────────────────────────────────────────────────────────────────

interface PlatformVerifyResult {
  platform: string;
  checked: boolean;
  postCount: number;
  livePostCount: number;
  dryRunPostCount: number;
  errors: string[];
  rateLimitWarning: boolean;
  posts: Array<{
    id: string;
    text: string;
    postedAt?: string;
    dryRun?: boolean;
  }>;
}

// ─── Local posted-tweets.json check ──────────────────────────────────────────

interface PostedTweetEntry {
  id: string;
  text: string;
  style: string;
  topic: string;
  postedAt: string;
  dryRun: boolean;
}

async function loadLocalPostLog(): Promise<PostedTweetEntry[]> {
  const logPath = resolve(
    __dirname,
    "../skills/social-engine/data/posted-tweets.json",
  );
  try {
    const raw = await readFile(logPath, "utf-8");
    return JSON.parse(raw) as PostedTweetEntry[];
  } catch {
    return [];
  }
}

// ─── Twitter verifier ─────────────────────────────────────────────────────────

async function verifyTwitter(n: number): Promise<PlatformVerifyResult> {
  const bearer = process.env.TWITTER_BEARER_TOKEN;
  const userId = process.env.TWITTER_USER_ID;

  const base: PlatformVerifyResult = {
    platform: "twitter",
    checked: false,
    postCount: 0,
    livePostCount: 0,
    dryRunPostCount: 0,
    errors: [],
    rateLimitWarning: false,
    posts: [],
  };

  if (!bearer || !userId) {
    base.errors.push("TWITTER_BEARER_TOKEN or TWITTER_USER_ID not configured");
    return base;
  }

  try {
    const res = await fetch(
      `https://api.twitter.com/2/users/${encodeURIComponent(userId)}/tweets` +
        `?max_results=${Math.min(n, 100)}&tweet.fields=created_at,text`,
      { headers: { Authorization: `Bearer ${bearer}` } },
    );

    const remaining = Number(res.headers.get("x-rate-limit-remaining") ?? 999);
    if (remaining <= 5) base.rateLimitWarning = true;

    if (!res.ok) {
      const body = await res.text();
      base.errors.push(`Twitter API error ${res.status}: ${body}`);
      return base;
    }

    const data = (await res.json()) as {
      data?: Array<{ id: string; text: string; created_at?: string }>;
    };

    base.checked = true;
    base.posts = (data.data ?? []).map((t) => ({
      id: t.id,
      text: t.text,
      postedAt: t.created_at,
    }));
    base.postCount = base.posts.length;
    base.livePostCount = base.postCount;

    // Cross-reference with local log to identify any dry-run entries
    const localLog = await loadLocalPostLog();
    const localIds = new Set(localLog.filter((e) => e.dryRun).map((e) => e.id));
    base.dryRunPostCount = base.posts.filter((p) => localIds.has(p.id)).length;
    base.livePostCount = base.postCount - base.dryRunPostCount;
  } catch (err) {
    base.errors.push((err as Error).message);
  }

  return base;
}

// ─── Farcaster verifier ───────────────────────────────────────────────────────

async function verifyFarcaster(n: number): Promise<PlatformVerifyResult> {
  const apiKey = process.env.FARCASTER_API_KEY;
  const fid = process.env.FARCASTER_FID;

  const base: PlatformVerifyResult = {
    platform: "farcaster",
    checked: false,
    postCount: 0,
    livePostCount: 0,
    dryRunPostCount: 0,
    errors: [],
    rateLimitWarning: false,
    posts: [],
  };

  if (!apiKey || !fid) {
    base.errors.push("FARCASTER_API_KEY or FARCASTER_FID not configured");
    return base;
  }

  try {
    const res = await fetch(
      `https://api.neynar.com/v2/farcaster/feed/user/casts?fid=${encodeURIComponent(fid)}&limit=${Math.min(n, 100)}&include_replies=false`,
      {
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
        },
      },
    );

    const remaining = Number(res.headers.get("x-ratelimit-remaining") ?? 999);
    if (remaining <= 5) base.rateLimitWarning = true;

    if (!res.ok) {
      const body = await res.text();
      base.errors.push(`Farcaster API error ${res.status}: ${body}`);
      return base;
    }

    const data = (await res.json()) as {
      casts?: Array<{ hash: string; text: string; timestamp: string }>;
    };

    base.checked = true;
    base.posts = (data.casts ?? []).map((c) => ({
      id: c.hash,
      text: c.text,
      postedAt: c.timestamp,
    }));
    base.postCount = base.posts.length;
    base.livePostCount = base.postCount; // Farcaster posts are always live
  } catch (err) {
    base.errors.push((err as Error).message);
  }

  return base;
}

// ─── Moltbook verifier ────────────────────────────────────────────────────────

async function verifyMoltbook(n: number): Promise<PlatformVerifyResult> {
  const apiKey = process.env.MOLTBOOK_API_KEY;
  const apiUrl = process.env.MOLTBOOK_API_URL ?? "https://api.moltbook.com/v1";

  const base: PlatformVerifyResult = {
    platform: "moltbook",
    checked: false,
    postCount: 0,
    livePostCount: 0,
    dryRunPostCount: 0,
    errors: [],
    rateLimitWarning: false,
    posts: [],
  };

  if (!apiKey) {
    base.errors.push("MOLTBOOK_API_KEY not configured");
    return base;
  }

  try {
    const res = await fetch(`${apiUrl}/feed?limit=${Math.min(n, 100)}`, {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
    });

    const remaining = Number(res.headers.get("x-ratelimit-remaining") ?? 999);
    if (remaining <= 5) base.rateLimitWarning = true;

    if (!res.ok) {
      const body = await res.text();
      base.errors.push(`Moltbook API error ${res.status}: ${body}`);
      return base;
    }

    const data = (await res.json()) as {
      posts?: Array<{ id: string; content: string; created_at: string }>;
    };

    base.checked = true;
    base.posts = (data.posts ?? []).map((p) => ({
      id: p.id,
      text: p.content,
      postedAt: p.created_at,
    }));
    base.postCount = base.posts.length;
    base.livePostCount = base.postCount;
  } catch (err) {
    base.errors.push((err as Error).message);
  }

  return base;
}

// ─── Report renderer ──────────────────────────────────────────────────────────

function renderReport(results: PlatformVerifyResult[]): void {
  const width = 64;
  const line = "─".repeat(width);

  console.log(`\n${"━".repeat(width)}`);
  console.log(" Social Post Verification Report");
  console.log(`${"━".repeat(width)}\n`);

  let allOk = true;

  for (const r of results) {
    const icon = r.checked ? (r.errors.length === 0 ? "✅" : "⚠️ ") : "❌";
    console.log(`${icon}  ${r.platform.toUpperCase()}`);
    console.log(line);

    if (!r.checked) {
      console.log(`  Not checked — ${r.errors.join(", ")}\n`);
      allOk = false;
      continue;
    }

    console.log(`  Posts found   : ${r.postCount}`);
    console.log(`  Live posts    : ${r.livePostCount}`);
    if (r.dryRunPostCount > 0) {
      console.log(
        `  Dry-run posts : ${r.dryRunPostCount} ⚠️  (not actually posted!)`,
      );
      allOk = false;
    }
    if (r.rateLimitWarning) {
      console.log("  Rate limit    : ⚠️  < 5 requests remaining");
      allOk = false;
    }
    if (r.errors.length > 0) {
      console.log(`  Errors        : ${r.errors.join("; ")}`);
      allOk = false;
    }

    if (r.posts.length > 0) {
      console.log("\n  Recent posts:");
      for (const p of r.posts.slice(0, 3)) {
        const preview = p.text.length > 60 ? p.text.slice(0, 57) + "…" : p.text;
        console.log(`    [${p.id.slice(0, 12)}…] "${preview}"`);
      }
    }

    console.log("");
  }

  console.log(`${"━".repeat(width)}`);
  if (allOk) {
    console.log(" ✅  All platforms verified — posts confirmed.\n");
  } else {
    console.log(" ⚠️   One or more platforms reported issues (see above).\n");
  }

  // Exit non-zero only if there are actual errors (not just unconfigured platforms)
  const hasErrors = results.some((r) =>
    r.errors.some((e) => !e.includes("not configured")),
  );
  if (hasErrors) process.exit(1);
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const isDryRun = process.env.SOCIAL_DRY_RUN !== "false";
  if (isDryRun) {
    console.log(
      '\n⚠️  SOCIAL_DRY_RUN is not set to "false" — live post verification skipped.',
    );
    console.log(
      "   Set SOCIAL_DRY_RUN=false in your .env to verify real posts.\n",
    );
    process.exit(0);
  }

  const platforms = ["twitter", "farcaster", "moltbook"].filter(
    (p) => !singlePlatform || p === singlePlatform,
  );

  console.log(`\n🔍  Verifying last ${N} post(s) on: ${platforms.join(", ")}`);

  const results = await Promise.all(
    platforms.map((p) => {
      switch (p) {
        case "twitter":
          return verifyTwitter(N);
        case "farcaster":
          return verifyFarcaster(N);
        case "moltbook":
          return verifyMoltbook(N);
        default:
          return Promise.resolve({
            platform: p,
            checked: false,
            postCount: 0,
            livePostCount: 0,
            dryRunPostCount: 0,
            errors: [`Unknown platform: ${p}`],
            rateLimitWarning: false,
            posts: [],
          } as PlatformVerifyResult);
      }
    }),
  );

  renderReport(results);
}

main().catch((err) => {
  console.error("\n❌  verify-social-posts failed:", err.message);
  process.exit(1);
});
