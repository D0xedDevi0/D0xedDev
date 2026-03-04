"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";
import PremiumDataSection from "@/app/components/PremiumDataSection";
import { X402_ENDPOINTS } from "@/lib/x402-config";

interface TradingStats {
  totalTrades: number;
  winRate: number;
  totalPnlEth: number;
}

interface TradingStatsData {
  openPositionCount: number;
  stats: TradingStats;
}

const STATS_META = [
  {
    key: "totalTrades",
    label: "Total Trades",
    emoji: "📊",
    border: "border-base-blue/30",
    text: "text-base-blue",
    format: (v: number) => v.toString(),
  },
  {
    key: "openPositionCount",
    label: "Open Positions",
    emoji: "📈",
    border: "border-purple-500/30",
    text: "text-purple-400",
    format: (v: number) => v.toString(),
  },
  {
    key: "winRate",
    label: "Win Rate",
    emoji: "🎯",
    border: "border-green-500/30",
    text: "text-green-400",
    format: (v: number) => `${v.toFixed(1)}%`,
  },
  {
    key: "totalPnlEth",
    label: "Total P&L",
    emoji: "💰",
    border: "border-yellow-500/30",
    text: "text-yellow-400",
    format: (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(6)} ETH`,
  },
];

export default function TradingPage() {
  const [statsData, setStatsData] = useState<TradingStatsData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = () =>
    fetch("/api/trading/stats")
      .then((r) => r.json())
      .then((d) => {
        if (d.status === "success") setStatsData(d.data);
      })
      .catch(() => {});

  useEffect(() => {
    fetchStats().finally(() => setLoading(false));
  }, []);

  const getStatValue = (key: string): number => {
    if (!statsData) return 0;
    if (key === "openPositionCount") return statsData.openPositionCount;
    return (statsData.stats as unknown as Record<string, number>)[key] ?? 0;
  };

  return (
    <PageContainer activePage="trading">
      {/* Header */}
      <section className="pt-32 pb-12 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="inline-flex items-center space-x-2 px-4 py-2 bg-base-blue/10 border border-base-blue/30 rounded-full mb-6">
            <span className="text-base-blue text-sm font-semibold">
              📈 TRADING ENGINE — BASE MAINNET
            </span>
          </div>
          <h2 className="text-4xl font-bold mb-4">
            Trading{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              Dashboard
            </span>
          </h2>
          <p className="text-gray-400 text-lg max-w-2xl">
            Real-time DEX trading engine on Aerodrome Finance. Scans new pools,
            runs the scam detector, and executes swaps on Base with configurable
            take-profit, stop-loss, and max-hold exits.
          </p>
        </div>
      </section>

      {/* Live Stats */}
      <section className="pb-12 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
            {STATS_META.map(({ key, label, emoji, border, text, format }) => (
              <div
                key={key}
                className={`bg-black/50 border ${border} rounded-xl p-5 text-center hover:opacity-90 transition`}
              >
                <p className="text-2xl mb-2">{emoji}</p>
                <p className={`text-3xl font-bold ${text}`}>
                  {loading ? "…" : format(getStatValue(key))}
                </p>
                <p className="text-gray-500 text-xs uppercase tracking-wide mt-1">
                  {label}
                </p>
              </div>
            ))}
          </div>
          <p className="text-gray-600 text-xs text-right">
            Free stats · refreshed every 30 s
          </p>
        </div>
      </section>

      {/* Engine Config */}
      <section className="pb-12 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-8">
            <h3 className="text-xl font-bold mb-6">⚙️ Engine Configuration</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
              {[
                { label: "DEX", value: "Aerodrome Finance (Base)" },
                { label: "Scan target", value: "New WETH / USDC pools" },
                { label: "ETH per trade", value: "0.01 ETH (configurable)" },
                { label: "Max slippage", value: "5% (500 bps)" },
                { label: "Take profit", value: "+100% (2×)" },
                { label: "Stop loss", value: "−50%" },
                { label: "Max hold time", value: "30 min" },
                { label: "Max open positions", value: "3" },
                { label: "Daily loss limit", value: "0.05 ETH" },
              ].map(({ label, value }) => (
                <div
                  key={label}
                  className="flex justify-between border-b border-base-blue/10 pb-2"
                >
                  <span className="text-gray-500">{label}</span>
                  <span className="text-gray-200 font-medium">{value}</span>
                </div>
              ))}
            </div>
            <p className="text-gray-600 text-xs mt-4">
              All parameters are configurable via environment variables — see{" "}
              <a
                href="https://github.com/BasedNUKEM/D0XEDDEV/blob/main/skills/trading-engine/SKILL.md"
                target="_blank"
                rel="noopener"
                className="text-base-blue hover:underline"
              >
                SKILL.md
              </a>{" "}
              for details.
            </p>
          </div>
        </div>
      </section>

      {/* Premium: Open Positions */}
      <section className="pb-12 px-4">
        <div className="max-w-7xl mx-auto">
          <PremiumDataSection<Record<string, unknown>>
            endpoint={X402_ENDPOINTS.TRADING_POSITIONS.path}
            priceUsdc={X402_ENDPOINTS.TRADING_POSITIONS.price}
            title="📈 Open Positions & P&L"
            description="All open and closed positions with full P&L breakdown."
          >
            {(data) => (
              <pre className="bg-black/60 border border-base-blue/10 rounded-xl p-4 text-xs text-green-400 overflow-x-auto max-h-96">
                {JSON.stringify(data, null, 2)}
              </pre>
            )}
          </PremiumDataSection>
        </div>
      </section>

      {/* Premium: Scanner Signals */}
      <section className="pb-20 px-4">
        <div className="max-w-7xl mx-auto">
          <PremiumDataSection<Record<string, unknown>>
            endpoint={X402_ENDPOINTS.TRADING_SIGNALS.path}
            priceUsdc={X402_ENDPOINTS.TRADING_SIGNALS.price}
            title="🔭 Recent Scanner Signals"
            description="Last 10 pool signals with safety scores and BUY / CAUTION / BLOCK outcomes."
          >
            {(data) => (
              <pre className="bg-black/60 border border-base-blue/10 rounded-xl p-4 text-xs text-green-400 overflow-x-auto max-h-96">
                {JSON.stringify(data, null, 2)}
              </pre>
            )}
          </PremiumDataSection>
        </div>
      </section>

      {/* How to run */}
      <section className="pb-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-8">
            <h3 className="text-xl font-bold mb-4">
              🚀 Run the Trading Engine
            </h3>
            <pre className="bg-black/70 border border-base-blue/20 rounded-lg p-4 text-sm text-green-400 overflow-x-auto">{`# Dry-run (paper trading — safe default)
npx tsx skills/trading-engine/scripts/start-engine.ts

# Live mode (set TRADING_DRY_RUN=false in .env)
TRADING_DRY_RUN=false npx tsx skills/trading-engine/scripts/start-engine.ts`}</pre>
            <p className="text-gray-600 text-xs mt-3">
              Always dry-run first. Set{" "}
              <code className="text-base-blue">ALCHEMY_API_KEY</code> and{" "}
              <code className="text-base-blue">TRADING_WALLET_PRIVATE_KEY</code>{" "}
              in your <code className="text-base-blue">.env</code>.
            </p>
          </div>
        </div>
      </section>

    </PageContainer>
  );
}
