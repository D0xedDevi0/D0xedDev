import { readFile } from "fs/promises";
import { resolve } from "path";
import { NextRequest, NextResponse } from "next/server";
import { adminAuthErrorResponse, verifyAdminRequest } from "../../auth";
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

export async function GET(req: NextRequest) {
  const auth = verifyAdminRequest(req);
  if (auth.ok === false) return adminAuthErrorResponse(auth);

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
