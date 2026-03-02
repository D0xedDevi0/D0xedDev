"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import WalletConnect from "@/app/components/WalletConnect";
import PaymentModal from "@/app/components/PaymentModal";
import { useWallet } from "@/app/components/WalletProvider";
import {
  decodePaymentRequired,
  getProofFromCache,
  cacheProof,
} from "@/app/lib/x402-client";
import type { X402PaymentRequired, SectionStatus } from "@/lib/x402-types";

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

  // Premium section state
  const { address } = useWallet();
  const [positionsData, setPositionsData] = useState<object | null>(null);
  const [signalsData, setSignalsData] = useState<object | null>(null);
  const [positionsStatus, setPositionsStatus] = useState<SectionStatus>("idle");
  const [signalsStatus, setSignalsStatus] = useState<SectionStatus>("idle");
  const [activePayment, setActivePayment] = useState<{
    section: "positions" | "signals";
    paymentRequired: X402PaymentRequired;
  } | null>(null);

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

  const fetchPremiumSection = useCallback(
    async (
      section: "positions" | "signals",
      extraHeaders?: Record<string, string>,
    ) => {
      if (!address) return;
      const endpoint =
        section === "positions"
          ? "/api/trading/positions"
          : "/api/trading/signals";
      const setStatus =
        section === "positions" ? setPositionsStatus : setSignalsStatus;

      setStatus("loading");

      const headers: Record<string, string> = {};
      const cachedProof = getProofFromCache(endpoint, address);
      if (cachedProof) Object.assign(headers, cachedProof);
      if (extraHeaders) Object.assign(headers, extraHeaders);

      try {
        const res = await fetch(endpoint, { headers });
        if (res.status === 402) {
          const headerVal = res.headers.get("payment-required");
          if (headerVal) {
            setActivePayment({
              section,
              paymentRequired: decodePaymentRequired(headerVal),
            });
          }
          setStatus("idle");
          return;
        }
        if (!res.ok) {
          setStatus("error");
          return;
        }
        const data = await res.json();
        if (section === "positions") setPositionsData(data);
        else setSignalsData(data);
        setStatus("loaded");
      } catch {
        setStatus("error");
      }
    },
    [address],
  );

  const handlePaymentSuccess = useCallback(
    async (paymentHeaders: Record<string, string>) => {
      if (!activePayment) return;
      const { section } = activePayment;
      const endpoint =
        section === "positions"
          ? "/api/trading/positions"
          : "/api/trading/signals";
      if (address) cacheProof(endpoint, address, paymentHeaders);
      setActivePayment(null);
      await fetchPremiumSection(section, paymentHeaders);
    },
    [activePayment, address, fetchPremiumSection],
  );

  const getStatValue = (key: string): number => {
    if (!statsData) return 0;
    if (key === "openPositionCount") return statsData.openPositionCount;
    return (statsData.stats as unknown as Record<string, number>)[key] ?? 0;
  };

  return (
    <main className="min-h-screen bg-gradient-to-b from-black via-slate-900 to-black">
      {/* Navigation */}
      <nav className="fixed top-0 w-full bg-black/50 backdrop-blur-md z-50 border-b border-base-blue/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <Link href="/" className="flex items-center space-x-2">
              <div className="text-2xl">🟦</div>
              <h1 className="text-xl font-bold bg-gradient-base bg-clip-text text-transparent">
                D0xedDev Agent Hub
              </h1>
            </Link>
            <div className="flex items-center space-x-6">
              <Link
                href="/agents"
                className="text-gray-300 hover:text-base-blue transition"
              >
                Agents
              </Link>
              <Link href="/trading" className="text-base-blue font-semibold">
                Trading
              </Link>
              <Link
                href="/tasks"
                className="text-gray-300 hover:text-base-blue transition"
              >
                Tasks
              </Link>
              <Link
                href="/intel"
                className="text-gray-300 hover:text-base-blue transition"
              >
                Intel
              </Link>
              <Link
                href="/revenue"
                className="text-gray-300 hover:text-base-blue transition"
              >
                Revenue
              </Link>
              <Link
                href="/token"
                className="text-gray-300 hover:text-base-blue transition"
              >
                Token
              </Link>
              <Link
                href="/admin"
                className="text-gray-300 hover:text-base-blue transition"
              >
                Admin
              </Link>
              <Link
                href="/api"
                className="text-gray-300 hover:text-base-blue transition"
              >
                API
              </Link>
              <WalletConnect />
            </div>
          </div>
        </div>
      </nav>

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
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-8">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h3 className="text-2xl font-bold">
                  📈 Open Positions &amp; P&amp;L
                </h3>
                <p className="text-gray-400 text-sm mt-1">
                  All open and closed positions with full P&amp;L breakdown.
                </p>
              </div>
              <span className="px-3 py-1 bg-base-blue/10 border border-base-blue/30 rounded-full text-xs text-base-blue font-semibold">
                0.02 USDC
              </span>
            </div>

            {positionsStatus === "idle" && !positionsData && (
              <div className="text-center py-8">
                {!address ? (
                  <>
                    <p className="text-5xl mb-4">🔒</p>
                    <p className="text-gray-400 mb-4">
                      Connect your wallet to unlock this data.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-5xl mb-4">🔒</p>
                    <p className="text-gray-400 mb-4">
                      View open + closed positions with P&amp;L breakdown.
                    </p>
                    <button
                      onClick={() => fetchPremiumSection("positions")}
                      className="px-6 py-3 bg-base-blue hover:bg-base-blue-dark rounded-lg font-bold transition glow-base"
                    >
                      Pay 0.02 USDC to Unlock
                    </button>
                  </>
                )}
              </div>
            )}

            {positionsStatus === "loading" && (
              <div className="text-center py-8 text-base-blue">
                <div className="text-4xl mb-3 animate-spin">⏳</div>
                <p>Loading positions…</p>
              </div>
            )}

            {positionsStatus === "error" && (
              <div className="text-center py-8 text-red-400">
                <p>⚠️ Failed to load positions. Please try again.</p>
                <button
                  onClick={() => fetchPremiumSection("positions")}
                  className="mt-3 px-4 py-2 bg-red-500/10 border border-red-500/30 rounded-lg text-sm hover:bg-red-500/20 transition"
                >
                  Retry
                </button>
              </div>
            )}

            {positionsStatus === "loaded" && positionsData && (
              <pre className="bg-black/60 border border-base-blue/10 rounded-xl p-4 text-xs text-green-400 overflow-x-auto max-h-96">
                {JSON.stringify(positionsData, null, 2)}
              </pre>
            )}
          </div>
        </div>
      </section>

      {/* Premium: Scanner Signals */}
      <section className="pb-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-8">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h3 className="text-2xl font-bold">
                  🔭 Recent Scanner Signals
                </h3>
                <p className="text-gray-400 text-sm mt-1">
                  Last 10 pool signals with safety scores and BUY / CAUTION /
                  BLOCK outcomes.
                </p>
              </div>
              <span className="px-3 py-1 bg-base-blue/10 border border-base-blue/30 rounded-full text-xs text-base-blue font-semibold">
                0.01 USDC
              </span>
            </div>

            {signalsStatus === "idle" && !signalsData && (
              <div className="text-center py-8">
                {!address ? (
                  <>
                    <p className="text-5xl mb-4">🔒</p>
                    <p className="text-gray-400 mb-4">
                      Connect your wallet to unlock this data.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-5xl mb-4">🔒</p>
                    <p className="text-gray-400 mb-4">
                      Last 10 scanner signals with risk flags from the scam
                      detector.
                    </p>
                    <button
                      onClick={() => fetchPremiumSection("signals")}
                      className="px-6 py-3 bg-base-blue hover:bg-base-blue-dark rounded-lg font-bold transition glow-base"
                    >
                      Pay 0.01 USDC to Unlock
                    </button>
                  </>
                )}
              </div>
            )}

            {signalsStatus === "loading" && (
              <div className="text-center py-8 text-base-blue">
                <div className="text-4xl mb-3 animate-spin">⏳</div>
                <p>Loading signals…</p>
              </div>
            )}

            {signalsStatus === "error" && (
              <div className="text-center py-8 text-red-400">
                <p>⚠️ Failed to load signals. Please try again.</p>
                <button
                  onClick={() => fetchPremiumSection("signals")}
                  className="mt-3 px-4 py-2 bg-red-500/10 border border-red-500/30 rounded-lg text-sm hover:bg-red-500/20 transition"
                >
                  Retry
                </button>
              </div>
            )}

            {signalsStatus === "loaded" && signalsData && (
              <pre className="bg-black/60 border border-base-blue/10 rounded-xl p-4 text-xs text-green-400 overflow-x-auto max-h-96">
                {JSON.stringify(signalsData, null, 2)}
              </pre>
            )}
          </div>
        </div>
      </section>

      {/* Payment modal */}
      {activePayment && (
        <PaymentModal
          paymentRequired={activePayment.paymentRequired}
          onSuccess={handlePaymentSuccess}
          onCancel={() => setActivePayment(null)}
        />
      )}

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

      {/* Footer */}
      <footer className="py-12 px-4 border-t border-base-blue/20">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center">
          <p className="text-gray-400 mb-4 md:mb-0">
            Built with 💙 by D0xedDev on{" "}
            <span className="text-base-blue font-semibold">Base L2</span>
          </p>
          <Link
            href="/"
            className="text-gray-400 hover:text-base-blue transition"
          >
            ← Back to Hub
          </Link>
        </div>
      </footer>
    </main>
  );
}
