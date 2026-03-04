import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";

// Try to get active agent count from the Express API
async function getActiveAgentCount(): Promise<number> {
  try {
    const apiBase = process.env.X402_SERVER_URL || "http://localhost:4020";
    const res = await fetch(`${apiBase}/api/agents?status=active`);
    if (res.ok) {
      const data = await res.json();
      return Array.isArray(data)
        ? data.length
        : (data.total ?? data.count ?? 0);
    }
  } catch {
    // Express server not reachable — return 0
  }
  return 0;
}

// Try to get trending tokens from the signals log
async function getTrendingTokens(): Promise<string[]> {
  try {
    const signalsPath = path.join(
      process.cwd(),
      "skills/trading-engine/data/signals-log.json",
    );
    const raw = await readFile(signalsPath, "utf-8");
    const signals = JSON.parse(raw);
    // Extract unique token addresses from recent BUY signals.
    // The trading engine uses `action` in older signal records and `decision` in newer ones.
    const buySignals = (
      Array.isArray(signals) ? signals : (signals.signals ?? [])
    )
      .filter(
        (s: Record<string, unknown>) =>
          s.action === "BUY" || s.decision === "BUY",
      )
      .slice(0, 5);
    return Array.from(
      new Set(
        buySignals
          .map(
            (s: Record<string, unknown>) =>
              (s.tokenAddress || s.token || s.address) as string | undefined,
          )
          .filter(Boolean),
      ),
    ) as string[];
  } catch {
    // Signals file not available
  }
  return [];
}

export async function GET() {
  const [activeAgents, trendingTokens] = await Promise.all([
    getActiveAgentCount(),
    getTrendingTokens(),
  ]);

  return NextResponse.json({
    timestamp: new Date().toISOString(),
    hubStatus: "operational",
    network:
      process.env.NEXT_PUBLIC_CHAIN_ID === "84532"
        ? "Base Sepolia (Testnet)"
        : "Base Mainnet",
    activeAgents,
    trendingTokens,
    version: "1.0.0",
  });
}
