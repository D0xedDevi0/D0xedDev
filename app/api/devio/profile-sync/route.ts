import { NextResponse } from "next/server";
import { readFile } from "fs/promises";

const BANKR_API = "https://api.bankr.bot";
const BANKR_KEY_PATH = "/opt/data/.bankr-api-key";

async function getBankrKey(): Promise<string> {
  // 1. Env var first (works on Vercel AND VPS)
  if (process.env.BANKR_API_KEY) return process.env.BANKR_API_KEY;
  // 2. VPS file path fallback (only exists on the VPS, silent no-op on Vercel)
  try {
    const key = await readFile(BANKR_KEY_PATH, "utf-8");
    return key.trim();
  } catch {
    return "";
  }
}

/**
 * POST /api/devio/profile-sync
 * Syncs DEVIO stats (fees, market cap, volume) to the Bankr agent profile timeline.
 * Called by cron or manual admin trigger.
 */
export async function POST() {
  const key = await getBankrKey();
  if (!key) {
    return NextResponse.json(
      { error: "BANKR_API_KEY not configured" },
      { status: 500 },
    );
  }

  const results: Record<string, string> = {};

  // 1. Update agent profile with current market-aware data
  try {
    // Fetch current token data for the profile update
    const [baseFees, rhFees] = await Promise.all([
      fetch(`${BANKR_API}/token-launches/0x112fd9bb2f09777cfcadefed92b3935568f20ba3/fees?days=30`, {
        headers: { "X-API-Key": key, "User-Agent": "D0xedDev-Hub/1.0" },
        signal: AbortSignal.timeout(10_000),
      }),
      fetch(`${BANKR_API}/token-launches/0xd5F54c34D599bcbC93B2197079f8949D38f83ba3/fees?days=30`, {
        headers: { "X-API-Key": key, "User-Agent": "D0xedDev-Hub/1.0" },
        signal: AbortSignal.timeout(10_000),
      }),
    ]);

    const baseData = baseFees.ok ? await baseFees.json() : {};
    const rhData = rhFees.ok ? await rhFees.json() : {};

    // API returns `dailyEarnings: [{date, weth}]` — no `totalUsdc` field.
    // Sum the 30-day WETH earnings for both chains.
    const sumWeth = (data: { dailyEarnings?: { weth?: string }[] }) =>
      (data.dailyEarnings ?? []).reduce(
        (acc, d) => acc + (parseFloat(d.weth || "0") || 0),
        0,
      );
    const totalFees30dWeth = sumWeth(baseData) + sumWeth(rhData);

    // Update profile with revised weekly revenue
    const profileUpdate = await fetch(`${BANKR_API}/agent/profile`, {
      method: "PUT",
      headers: {
        "X-API-Key": key,
        "Content-Type": "application/json",
        "User-Agent": "D0xedDev-Hub/1.0",
      },
      body: JSON.stringify({
        // Only the fields that are settable
        description: `DEVIO — Base L2 token by D0xedDev. Deployed on Base & Robinhood. Multi-chain DeFi with x402 agentic payments. 30-day fees: ${totalFees30dWeth.toFixed(6)} WETH. 🟦`,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    results.profileUpdate = profileUpdate.ok
      ? `OK (${profileUpdate.status})`
      : `Failed: ${profileUpdate.status}`;
  } catch (e) {
    results.profileUpdate = `Error: ${(e as Error).message}`;
  }

  // 2. Add a timeline entry summarizing current stats
  try {
    const timelineEntry = await fetch(`${BANKR_API}/agent/profile/update`, {
      method: "POST",
      headers: {
        "X-API-Key": key,
        "Content-Type": "application/json",
        "User-Agent": "D0xedDev-Hub/1.0",
      },
      body: JSON.stringify({
        title: "🟦 DEVIO Stats Sync",
        content: `Automated stats sync from D0xedDev Hub. Multi-chain DEVIO is live on Base & Robinhood. x402 payment endpoints operational. ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}.`,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    results.timelineUpdate = timelineEntry.ok
      ? `OK (${timelineEntry.status})`
      : `Failed: ${timelineEntry.status}`;
  } catch (e) {
    results.timelineUpdate = `Error: ${(e as Error).message}`;
  }

  return NextResponse.json({
    ok: true,
    syncedAt: new Date().toISOString(),
    results,
  });
}
