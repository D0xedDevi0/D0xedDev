import { NextResponse } from "next/server";
import { NEW_DEVIO_ADDRESS, RH_DEVIO_ADDRESS } from "@/app/lib/devio-registry";
import { readFile } from "fs/promises";
import { resolve } from "path";

// Bankr API base — same credentials used by bankr-gateway.ts
const BANKR_API = "https://api.bankr.bot";
const BANKR_KEY_PATH = "/opt/data/.bankr-api-key";

async function getBankrKey(): Promise<string> {
  try {
    const key = await readFile(BANKR_KEY_PATH, "utf-8");
    return key.trim();
  } catch {
    return process.env.BANKR_API_KEY || "";
  }
}

async function bankrGet(path: string): Promise<any> {
  const key = await getBankrKey();
  const res = await fetch(`${BANKR_API}${path}`, {
    headers: {
      "X-API-Key": key,
      "User-Agent": "D0xedDev-Hub/1.0",
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Bankr ${res.status}: ${res.statusText}`);
  return res.json();
}

interface DevioBankrStats {
  base: {
    address: string;
    name: string;
    symbol: string;
    deployer: string;
    feeRecipient: string;
    totalFeesUsdc: number;
    fees30dUsdc: number;
    createdAt: string;
  } | null;
  robinhood: {
    address: string;
    name: string;
    symbol: string;
    deployer: string;
    feeRecipient: string;
    totalFeesUsdc: number;
    fees30dUsdc: number;
    createdAt: string;
  } | null;
  agentProfile: {
    profileId: string;
    approved: boolean;
    weeklyRevenue: number;
    marketCap: number;
    tokenAddress: string;
    tokenChainId: number;
    updatedAt: string;
  } | null;
  cachedAt: string;
}

// 5-minute in-memory cache
let cache: { data: DevioBankrStats; ts: number } | null = null;
const CACHE_TTL = 5 * 60 * 1000;

export async function GET(): Promise<NextResponse> {
  if (cache && Date.now() - cache.ts < CACHE_TTL) {
    return NextResponse.json(cache.data, {
      headers: { "X-Cache": "HIT", "Cache-Control": "public, max-age=60" },
    });
  }

  const stats: DevioBankrStats = {
    base: null,
    robinhood: null,
    agentProfile: null,
    cachedAt: new Date().toISOString(),
  };

  // Fetch Base DEVIO token launch data
  try {
    const baseData = await bankrGet(`/token-launches/${NEW_DEVIO_ADDRESS}`);
    const fees30d = await bankrGet(
      `/token-launches/${NEW_DEVIO_ADDRESS}/fees?days=30`,
    );

    stats.base = {
      address: NEW_DEVIO_ADDRESS,
      name: baseData.name || "DEVIO",
      symbol: baseData.symbol || "DEVIO",
      deployer: baseData.deployer || "",
      feeRecipient: baseData.feeRecipient?.walletAddress || "",
      totalFeesUsdc: parseFloat(fees30d.totalUsdc || "0") || 0,
      fees30dUsdc: parseFloat(fees30d.totalUsdc || "0") || 0,
      createdAt: baseData.createdAt || "",
    };
  } catch (e) {
    console.warn("Bankr Base DEVIO fetch failed:", (e as Error).message);
  }

  // Fetch Robinhood DEVIO token launch data
  try {
    const rhData = await bankrGet(`/token-launches/${RH_DEVIO_ADDRESS}`);
    const rhFees30d = await bankrGet(
      `/token-launches/${RH_DEVIO_ADDRESS}/fees?days=30`,
    );

    stats.robinhood = {
      address: RH_DEVIO_ADDRESS,
      name: rhData.name || "DEVIO",
      symbol: rhData.symbol || "DEVIO",
      deployer: rhData.deployer || "",
      feeRecipient: rhData.feeRecipient?.walletAddress || "",
      totalFeesUsdc: parseFloat(rhFees30d.totalUsdc || "0") || 0,
      fees30dUsdc: parseFloat(rhFees30d.totalUsdc || "0") || 0,
      createdAt: rhData.createdAt || "",
    };
  } catch (e) {
    console.warn("Bankr Robinhood DEVIO fetch failed:", (e as Error).message);
  }

  // Fetch agent profile
  try {
    const profile = await bankrGet("/agent/profile");
    stats.agentProfile = {
      profileId: profile.id || "",
      approved: profile.approved || false,
      weeklyRevenue: parseFloat(profile.weeklyRevenueUsdc || "0") || 0,
      marketCap: parseFloat(profile.marketCap || "0") || 0,
      tokenAddress: profile.tokenAddress || "",
      tokenChainId: profile.tokenChainId || 0,
      updatedAt: profile.updatedAt || "",
    };
  } catch (e) {
    console.warn("Bankr agent profile fetch failed:", (e as Error).message);
  }

  cache = { data: stats, ts: Date.now() };

  return NextResponse.json(stats, {
    headers: { "X-Cache": "MISS", "Cache-Control": "public, max-age=60" },
  });
}
