import { NextResponse } from "next/server";

// TODO (Phase 2): Wire activeAgents and trendingTokens to the trading engine registry.
// For now, activeAgents is a placeholder count and trendingTokens is an empty array.
// x402 payment gating happens at the Express server level (api.d0xeddev.com) — this
// Next.js route is a free internal endpoint used by the frontend.

export async function GET() {
  return NextResponse.json({
    timestamp: new Date().toISOString(),
    hubStatus: "operational",
    network:
      process.env.NEXT_PUBLIC_CHAIN_ID === "84532"
        ? "Base Sepolia (Testnet)"
        : "Base Mainnet",
    activeAgents: 0,
    trendingTokens: [] as string[],
    version: "1.0.0",
  });
}
