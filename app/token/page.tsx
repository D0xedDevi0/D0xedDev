"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface TokenStats {
  price: number;
  marketCap: number;
  fdv: number;
  volume24h: number;
  circulating: string;
  totalSupply: string;
  holders: number;
  topHolders: Array<{ address: string; balance: string; percentage: number }>;
}

export default function TokenPage() {
  const [stats, setStats] = useState<TokenStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchTokenStats();
    const interval = setInterval(fetchTokenStats, 60000);
    return () => clearInterval(interval);
  }, []);

  async function fetchTokenStats() {
    try {
      const res = await fetch("/api/token/stats");
      const data = await res.json();
      setStats(data);
      setLoading(false);
    } catch (error) {
      console.error("Failed to fetch token stats:", error);
      setLoading(false);
    }
  }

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
              <Link
                href="/trading"
                className="text-gray-300 hover:text-base-blue transition"
              >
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
              <Link href="/token" className="text-base-blue font-semibold">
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
            </div>
          </div>
        </div>
      </nav>

      {/* Header */}
      <section className="pt-32 pb-8 px-4">
        <div className="max-w-6xl mx-auto">
          <h1 className="text-4xl font-bold text-white mb-2">
            💎 $DEVIO Token
          </h1>
          <p className="text-gray-400 mb-2">
            D0xedDev&apos;s Native Token for the Autonomous Agent Economy
          </p>
          <div className="flex gap-4 text-sm">
            <Link href="/token" className="text-base-blue font-semibold">
              Overview
            </Link>
            <Link
              href="/token/vesting"
              className="text-gray-400 hover:text-base-blue transition"
            >
              Vesting
            </Link>
            <Link
              href="/token/distribution"
              className="text-gray-400 hover:text-base-blue transition"
            >
              Distribution
            </Link>
            <Link
              href="/token/governance"
              className="text-gray-400 hover:text-base-blue transition"
            >
              Governance
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 pb-16">
        {loading ? (
          <div className="text-center text-gray-400 py-16">
            Loading token data...
          </div>
        ) : (
          <>
            {/* Price Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
              <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700">
                <div className="text-sm text-gray-400 mb-2">Current Price</div>
                <div className="text-3xl font-bold text-white">
                  ${stats?.price.toFixed(6)}
                </div>
                <div className="text-xs text-green-400 mt-2">↑ 15% (7d)</div>
              </div>
              <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700">
                <div className="text-sm text-gray-400 mb-2">Market Cap</div>
                <div className="text-3xl font-bold text-white">
                  $
                  {(stats?.marketCap || 0).toLocaleString("en-US", {
                    maximumFractionDigits: 0,
                  })}
                </div>
                <div className="text-xs text-gray-500 mt-2">
                  Based on circulating supply
                </div>
              </div>
              <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700">
                <div className="text-sm text-gray-400 mb-2">FDV</div>
                <div className="text-3xl font-bold text-white">
                  $
                  {(stats?.fdv || 0).toLocaleString("en-US", {
                    maximumFractionDigits: 0,
                  })}
                </div>
                <div className="text-xs text-gray-500 mt-2">
                  Fully diluted valuation
                </div>
              </div>
              <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700">
                <div className="text-sm text-gray-400 mb-2">24h Volume</div>
                <div className="text-3xl font-bold text-white">
                  $
                  {(stats?.volume24h || 0).toLocaleString("en-US", {
                    maximumFractionDigits: 0,
                  })}
                </div>
                <div className="text-xs text-gray-500 mt-2">Uniswap V3</div>
              </div>
            </div>

            {/* Price Chart Placeholder */}
            <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700 mb-8">
              <h2 className="text-xl font-bold text-white mb-4">
                Price Chart (24h)
              </h2>
              <div className="h-64 bg-slate-900/60 rounded flex items-center justify-center">
                <p className="text-gray-500">Chart integration coming soon</p>
              </div>
            </div>

            {/* Top Holders & Supply */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700">
                <h2 className="text-xl font-bold text-white mb-4">
                  Top Holders
                </h2>
                <div className="space-y-3">
                  {stats?.topHolders.map((holder, idx) => (
                    <div
                      key={idx}
                      className="flex justify-between items-center p-3 bg-slate-900/60 rounded"
                    >
                      <div>
                        <div className="text-sm font-mono text-gray-400">
                          {holder.address.slice(0, 6)}...
                          {holder.address.slice(-4)}
                        </div>
                        <div className="text-xs text-gray-500">
                          {holder.balance} DEVIO
                        </div>
                      </div>
                      <div className="text-sm font-bold text-white">
                        {holder.percentage.toFixed(2)}%
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700">
                <h2 className="text-xl font-bold text-white mb-4">
                  Supply Breakdown
                </h2>
                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between mb-2">
                      <span className="text-sm text-gray-400">
                        Circulating (40%)
                      </span>
                      <span className="text-sm font-bold text-white">
                        {stats?.circulating}
                      </span>
                    </div>
                    <div className="w-full bg-slate-900 rounded h-2">
                      <div
                        className="bg-green-500 h-2 rounded"
                        style={{ width: "40%" }}
                      ></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-2">
                      <span className="text-sm text-gray-400">
                        Locked (60%)
                      </span>
                      <span className="text-sm font-bold text-white">
                        600,000,000
                      </span>
                    </div>
                    <div className="w-full bg-slate-900 rounded h-2">
                      <div
                        className="bg-red-500 h-2 rounded"
                        style={{ width: "60%" }}
                      ></div>
                    </div>
                  </div>
                  <div className="pt-4 border-t border-slate-700">
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-400">
                        Total Supply
                      </span>
                      <span className="text-sm font-bold text-white">
                        {stats?.totalSupply}
                      </span>
                    </div>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-400">Holders</span>
                    <span className="text-sm font-bold text-white">
                      {stats?.holders.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
