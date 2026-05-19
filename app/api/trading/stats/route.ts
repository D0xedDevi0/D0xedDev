import { NextResponse } from "next/server";
import {
  hasTradingStatsDataShape,
  normalizeTradingStatsResponse,
} from "@/app/lib/public-status";
import { getX402ApiBase } from "@/app/api/lib/x402-upstream";

// Proxy to the x402 server's free trading stats endpoint.
// Always returns a public-safe, typed cockpit shape so the homepage/trading UI
// can degrade gracefully when the upstream x402 server is unavailable.
export async function GET() {
  const updatedAt = new Date().toISOString();
  const apiBase = getX402ApiBase();

  try {
    const res = await fetch(`${apiBase}/api/trading/stats`, {
      next: { revalidate: 30 },
    });

    if (!res.ok) {
      const payload = normalizeTradingStatsResponse(
        null,
        updatedAt,
        "fallback",
        "Trading stats upstream returned a non-OK response.",
      );
      return NextResponse.json(payload);
    }

    const upstream = await res.json();
    const upstreamHasValidData = hasTradingStatsDataShape(upstream?.data);
    const payload = normalizeTradingStatsResponse(
      upstream,
      updatedAt,
      "x402",
      upstream?.status === "success" && upstreamHasValidData
        ? undefined
        : "Trading stats upstream returned an unexpected shape.",
    );

    return NextResponse.json(payload);
  } catch {
    const payload = normalizeTradingStatsResponse(
      null,
      updatedAt,
      "fallback",
      "Could not reach x402 trading stats upstream.",
    );
    return NextResponse.json(payload);
  }
}
