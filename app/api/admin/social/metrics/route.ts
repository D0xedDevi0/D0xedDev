import { readFile } from "fs/promises";
import { resolve } from "path";
import { NextRequest, NextResponse } from "next/server";
import { getAddress, verifyMessage } from "ethers";
import { buildAdminSocialMetricsData } from "./metrics-model";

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
const AUTONOMY_DECISION_RECEIPTS_PATH = resolve(
  SOCIAL_DATA_DIR,
  "autonomy-decision-receipts.json",
);
const LIVE_WINDOW_RECEIPTS_PATH = resolve(
  SOCIAL_DATA_DIR,
  "live-window-receipts.json",
);
function normalizeAdminWallet(address: string): string | null {
  try {
    return getAddress(address.trim()).toLowerCase();
  } catch {
    return null;
  }
}

const ADMIN_WALLETS = (() => {
  const multi = process.env.TRUSTED_ADMIN_WALLETS;
  if (multi) {
    const parsed = new Set(
      multi
        .split(",")
        .map(normalizeAdminWallet)
        .filter((address): address is string => Boolean(address)),
    );
    if (parsed.size > 0) return parsed;
  }
  return new Set([
    (
      process.env.TRUSTED_ADMIN_WALLET ||
      process.env.ADMIN_WALLET ||
      "0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e"
    ).toLowerCase(),
  ]);
})();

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
    if (!ADMIN_WALLETS.has(recovered.toLowerCase())) {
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

    return NextResponse.json({
      status: "success",
      data: buildAdminSocialMetricsData({
        posts: postsRaw,
        engagementLog: engagementRaw,
        performanceMemory,
        watchlist: watchlistRaw,
        killSwitch,
        circuitBreaker,
        autonomyDecisionReceiptsPath: AUTONOMY_DECISION_RECEIPTS_PATH,
        liveWindowReceiptsPath: LIVE_WINDOW_RECEIPTS_PATH,
      }),
    });
  } catch {
    return NextResponse.json(
      { status: "error", message: "Failed to fetch social metrics." },
      { status: 500 },
    );
  }
}
