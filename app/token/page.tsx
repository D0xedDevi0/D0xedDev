"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";
import { USDC_BASE_ADDRESS } from "@/app/lib/constants";
import {
  NEW_DEVIO_ADDRESS,
  DEVIO_TOTAL_SUPPLY,
  DEVIO_LINKS,
} from "@/app/lib/devio-registry";

// Always use the active (new Bankr) token address from the registry.
// Env var NEXT_PUBLIC_DEVIO_TOKEN_ADDRESS can override but defaults to the real one.
const DEVIO_TOKEN_ADDRESS =
  process.env.NEXT_PUBLIC_DEVIO_TOKEN_ADDRESS || NEW_DEVIO_ADDRESS;

const BASESCAN_TOKEN_URL = `https://basescan.org/token/${DEVIO_TOKEN_ADDRESS}`;
const AERODROME_SWAP_URL = DEVIO_LINKS.aerodrome;
const UNISWAP_SWAP_URL = DEVIO_LINKS.uniswap;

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
    <PageContainer activePage="token">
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
            <Link
              href="/token/burns"
              className="text-gray-400 hover:text-base-blue transition"
            >
              Burns 🔥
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
                <div className="text-xs text-gray-500 mt-2">Uniswap V4 (Doppler)</div>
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
                        LP / Circulating (85%)
                      </span>
                      <span className="text-sm font-bold text-white">
                        {DEVIO_TOTAL_SUPPLY.toLocaleString("en-US", {
                          maximumFractionDigits: 0,
                        })}
                      </span>
                    </div>
                    <div className="w-full bg-slate-900 rounded h-2">
                      <div
                        className="bg-green-500 h-2 rounded"
                        style={{ width: "85%" }}
                      ></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-2">
                      <span className="text-sm text-gray-400">
                        Vesting (15% — 2yr, 30d cliff)
                      </span>
                      <span className="text-sm font-bold text-white">
                        {(DEVIO_TOTAL_SUPPLY * 0.15).toLocaleString(
                          "en-US",
                          { maximumFractionDigits: 0 },
                        )}
                      </span>
                    </div>
                    <div className="w-full bg-slate-900 rounded h-2">
                      <div
                        className="bg-orange-500 h-2 rounded"
                        style={{ width: "15%" }}
                      ></div>
                    </div>
                  </div>
                  <div className="pt-4 border-t border-slate-700 text-sm text-gray-500">
                    🟦 Bankr Doppler launch · 100B supply · 0.7% swap fee (95% creator)
                    <br />
                    <a
                      href="https://dexscreener.com/base/0x59f925c8a3edb88c7b4c5909715b76a7bcb06b4b0a031afc254cb5d1d0a27a27"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-base-blue hover:underline"
                    >
                      View on DexScreener →
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Contract Info */}
        <div className="mt-8 bg-slate-800/60 rounded-lg p-6 border border-slate-700">
          <h2 className="text-xl font-bold text-white mb-4">
            📋 Contract Info
          </h2>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between items-center">
              <span className="text-gray-400">Network</span>
              <span className="text-white font-medium">
                Base Mainnet (Chain 8453)
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-400">Contract</span>
              {DEVIO_TOKEN_ADDRESS && BASESCAN_TOKEN_URL ? (
                <a
                  href={BASESCAN_TOKEN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-base-blue hover:underline font-mono text-xs"
                >
                  {DEVIO_TOKEN_ADDRESS.slice(0, 10)}…
                  {DEVIO_TOKEN_ADDRESS.slice(-8)}
                </a>
              ) : (
                <span className="text-yellow-400 text-xs">
                  ⚠️ Not deployed yet
                </span>
              )}
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-400">Decimals</span>
              <span className="text-white font-medium">18</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-400">Max Supply</span>
              <span className="text-white font-medium">
                100,000,000,000 $DEVIO
              </span>
            </div>
            {BASESCAN_TOKEN_URL && (
              <div className="pt-2">
                <a
                  href={BASESCAN_TOKEN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-base-blue hover:underline text-sm"
                >
                  View on Basescan →
                </a>
              </div>
            )}
          </div>
        </div>

        {/* Buy / Trade CTA */}
        <div className="mt-8 bg-slate-800/60 rounded-lg p-6 border border-slate-700">
          <h2 className="text-xl font-bold text-white mb-4">💱 Buy $DEVIO</h2>
          <p className="text-gray-400 text-sm mb-4">
            Trade $DEVIO with USDC on Base Mainnet via Aerodrome or Uniswap V3.
          </p>
          {AERODROME_SWAP_URL && UNISWAP_SWAP_URL ? (
            <div className="flex flex-col sm:flex-row gap-3">
              <a
                href={AERODROME_SWAP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 text-center py-3 px-4 bg-base-blue hover:bg-base-blue-dark rounded-lg font-bold transition glow-base text-white"
              >
                🚀 Buy on Aerodrome
              </a>
              <a
                href={UNISWAP_SWAP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 text-center py-3 px-4 bg-pink-600/80 hover:bg-pink-600 rounded-lg font-bold transition text-white"
              >
                🦄 Buy on Uniswap
              </a>
            </div>
          ) : (
            <p className="text-yellow-400 text-sm">
              ⚠️ Trading links unavailable — token contract not yet deployed.
            </p>
          )}
        </div>
      </div>
    </PageContainer>
  );
}
