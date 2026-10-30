import { NextResponse } from "next/server";
import { normalizeTokenStatsResponse } from "@/app/lib/public-status";
import { NEW_DEVIO_ADDRESS } from "@/app/lib/devio-registry";

// DexScreener indexes by token address. The registry's V4 pool id (bytes32) is not
// a resolvable pair address, so look the token up directly and let the provider
// return whichever pools it has indexed.
const DEXSCREENER_TOKEN_API = "https://api.dexscreener.com/latest/dex/tokens";
const DEVIO = NEW_DEVIO_ADDRESS.toLowerCase();

function metric(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value === "string" && /^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(value)) {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  return null;
}

function isDevioSide(side: any): boolean {
  return typeof side?.address === "string" && side.address.toLowerCase() === DEVIO;
}

function liquidityOf(pair: any): number {
  return metric(pair?.liquidity?.usd) ?? 0;
}

export async function GET() {
  const updatedAt = new Date().toISOString();
  try {
    const response = await fetch(`${DEXSCREENER_TOKEN_API}/${NEW_DEVIO_ADDRESS}`, {
      next: { revalidate: 60 },
    });
    if (!response.ok) throw new Error("Market source unavailable");
    const data = await response.json();
    const pairs = Array.isArray(data?.pairs) ? data.pairs : [];

    // Only Base pools that actually contain DEVIO, deepest liquidity first.
    const candidates = pairs
      .filter(
        (pair: any) =>
          String(pair?.chainId ?? "").toLowerCase() === "base" &&
          (isDevioSide(pair?.baseToken) || isDevioSide(pair?.quoteToken)),
      )
      .sort((a: any, b: any) => liquidityOf(b) - liquidityOf(a));

    const pair = candidates[0];

    if (!pair) {
      return NextResponse.json(
        normalizeTokenStatsResponse(
          null,
          updatedAt,
          "DEVIO is not indexed by DexScreener yet; no market or holder values substituted.",
        ),
      );
    }

    // DexScreener's price and valuations describe the base token. When DEVIO
    // is the quote token, leave those fields unknown rather than misattributing
    // another asset's price or guessing a conversion.
    const devioIsBase = isDevioSide(pair.baseToken);
    const price = devioIsBase ? metric(pair.priceUsd) : null;

    const volume24h = metric(pair.volume?.h24);
    const marketLive = price !== null && volume24h !== null;

    return NextResponse.json(
      normalizeTokenStatsResponse(
        {
          status: marketLive ? "ready" : "degraded",
          message: marketLive
            ? "Live market metrics from DexScreener; holder counts and on-chain supply are not provided by this source and are shown as unavailable."
            : "Market source returned incomplete metrics; unavailable values are shown as unavailable rather than estimated.",
          price,
          marketCap: devioIsBase ? metric(pair.marketCap) : null,
          fdv: devioIsBase ? metric(pair.fdv) : null,
          volume24h,
          circulating: null,
          totalSupply: null,
          holders: null,
          topHolders: [],
        },
        updatedAt,
      ),
    );
  } catch {
    return NextResponse.json(
      normalizeTokenStatsResponse(
        null,
        updatedAt,
        "Token stats unavailable; no market or holder values substituted.",
      ),
    );
  }
}
