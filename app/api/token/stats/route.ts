import { NextResponse } from "next/server";
import { normalizeTokenStatsResponse } from "@/app/lib/public-status";
import { NEW_DEVIO_ADDRESS, DEVIO_PAIR_ADDRESS, DEVIO_TOTAL_SUPPLY } from "@/app/lib/devio-registry";

const DEXSCREENER_API = "https://api.dexscreener.com/latest/dex/pairs/base";

export async function GET() {
  const updatedAt = new Date().toISOString();

  try {
    // 1. Fetch live price/vol from DexScreener (the pair is the Doppler pool)
    const pairUrl = `${DEXSCREENER_API}/${DEVIO_PAIR_ADDRESS}`;
    let dexData: any = null;
    try {
      const dexResp = await fetch(pairUrl, { next: { revalidate: 60 } });
      const dexJson = await dexResp.json();
      dexData = (dexJson.pair || dexJson.pairs?.[0]) ?? null;
    } catch {
      console.warn("DexScreener unreachable — using registry fallback");
    }

    const price = dexData?.priceUsd ? parseFloat(dexData.priceUsd) : 0;
    const fdv = dexData?.fdv ? parseFloat(dexData.fdv) : 0;
    const marketCap = dexData?.marketCap ? parseFloat(dexData.marketCap) : fdv;
    const volume24h = dexData?.volume?.h24 ? parseFloat(dexData.volume.h24) : 0;
    const txns24h = dexData?.txns?.h24 ?? { buys: 0, sells: 0 };

    const payload = normalizeTokenStatsResponse(
      {
        status: "ready",
        address: NEW_DEVIO_ADDRESS,
        price,
        marketCap,
        fdv,
        volume24h,
        circulating: DEVIO_TOTAL_SUPPLY.toLocaleString("en-US", {
          maximumFractionDigits: 0,
        }),
        totalSupply: DEVIO_TOTAL_SUPPLY.toLocaleString("en-US", {
          maximumFractionDigits: 0,
        }),
        holders: txns24h.buys + txns24h.sells > 0 ? "live" : "no activity yet",
        topHolders: [],
      },
      updatedAt,
    );

    return NextResponse.json(payload);
  } catch (error) {
    console.error("Token stats error:", error);
    const payload = normalizeTokenStatsResponse(
      null,
      updatedAt,
      "Token stats unavailable — showing public fallback.",
    );
    return NextResponse.json(payload);
  }
}
