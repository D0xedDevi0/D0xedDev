import { NextResponse } from "next/server";
import {
  FALLBACK_TRADING_STATS,
  hasTradingStatsDataShape,
  normalizeTradingStatsData,
  type TradingStatsResponse,
} from "@/app/lib/public-status";

// Proxy to the x402 server's free trading stats endpoint.
// Always returns a public-safe, typed cockpit shape so the homepage/trading UI
// can degrade gracefully when the upstream x402 server is unavailable.
export async function GET() {
  const updatedAt = new Date().toISOString();
  const apiBase =
    process.env.NEXT_PUBLIC_X402_SERVER_URL || "https://api.d0xeddev.com";

  try {
    const res = await fetch(`${apiBase}/api/trading/stats`, {
      next: { revalidate: 30 },
    });

    if (!res.ok) {
      const payload: TradingStatsResponse = {
        status: "degraded",
        updatedAt,
        message: "Trading stats upstream returned a non-OK response.",
        data: FALLBACK_TRADING_STATS,
        source: "fallback",
      };
      return NextResponse.json(payload);
    }

    const upstream = await res.json();
    const hasValidData = hasTradingStatsDataShape(upstream?.data);
    const upstreamStatus =
      upstream?.status === "success" && hasValidData ? "ready" : "degraded";
    const payload: TradingStatsResponse = {
      status: upstreamStatus,
      updatedAt,
      ...(upstreamStatus === "degraded"
        ? { message: "Trading stats upstream returned an unexpected shape." }
        : {}),
      data: normalizeTradingStatsData(upstream?.data),
      source: hasValidData ? "x402" : "fallback",
    };

    return NextResponse.json(payload);
  } catch {
    const payload: TradingStatsResponse = {
      status: "degraded",
      updatedAt,
      message: "Could not reach x402 trading stats upstream.",
      data: FALLBACK_TRADING_STATS,
      source: "fallback",
    };
    return NextResponse.json(payload);
  }
}
