"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";

const FLYWHEEL_ADDRESS = process.env.NEXT_PUBLIC_DEVIO_FLYWHEEL_ADDRESS ?? null;
const BASESCAN_URL = FLYWHEEL_ADDRESS
  ? `https://basescan.org/address/${FLYWHEEL_ADDRESS}`
  : null;

interface FlywheelStats {
  totalUsdcProcessed: string;
  totalDevioBurned: string;
  burnCount: number;
  burnPercentageBps: number;
  lastBurnTimestamp: string | null;
  contractAddress: string | null;
}

interface BurnEvent {
  payer: string;
  usdcAmount: string;
  devioBurned: string;
  totalBurned: string;
  blockNumber: number;
  txHash: string;
  timestamp: string | null;
}

export default function BurnsDashboard() {
  const [stats, setStats] = useState<FlywheelStats | null>(null);
  const [burns, setBurns] = useState<BurnEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [burnsLoading, setBurnsLoading] = useState(true);

  useEffect(() => {
    fetchStats();
    fetchBurnHistory();
    const interval = setInterval(fetchStats, 30000);
    return () => clearInterval(interval);
  }, []);

  async function fetchStats() {
    try {
      const res = await fetch("/api/flywheel");
      const data = await res.json();
      setStats(data);
      setLoading(false);
    } catch (error) {
      console.error("Failed to fetch flywheel stats:", error);
      setLoading(false);
    }
  }

  async function fetchBurnHistory() {
    try {
      // Server-side route handles Basescan API key securely
      const res = await fetch("/api/flywheel/history");
      const data = await res.json();
      setBurns(data.burns ?? []);
    } catch (error) {
      console.error("Failed to fetch burn history:", error);
    } finally {
      setBurnsLoading(false);
    }
  }

  // Deflationary rate: burns per day based on first/last event timestamps
  const burnsPerDay =
    burns.length >= 2 && burns[0].timestamp && burns[burns.length - 1].timestamp
      ? (() => {
          const first = new Date(burns[burns.length - 1].timestamp!).getTime();
          const last = new Date(burns[0].timestamp!).getTime();
          const days = (last - first) / 86400000 || 1;
          return (burns.length / days).toFixed(2);
        })()
      : null;

  return (
    <PageContainer activePage="token">
      {/* Header */}
      <section className="pt-32 pb-8 px-4">
        <div className="max-w-6xl mx-auto">
          <h1 className="text-4xl font-bold text-white mb-2">
            🔥 $DEVIO Burn Dashboard
          </h1>
          <p className="text-gray-400 mb-2">
            Every x402 payment burns $DEVIO permanently — deflationary flywheel
            in action.
          </p>
          <div className="flex gap-4 text-sm">
            <Link
              href="/token"
              className="text-gray-400 hover:text-base-blue transition"
            >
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
            <Link href="/token/burns" className="text-base-blue font-semibold">
              Burns
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 pb-16">
        {loading ? (
          <div className="text-center text-gray-400 py-16">
            Loading burn data...
          </div>
        ) : (
          <>
            {/* Hero: Total Burned */}
            <div className="bg-gradient-to-r from-orange-900/40 to-red-900/40 rounded-2xl p-10 border border-orange-500/30 mb-8 text-center">
              <div className="text-sm text-orange-300 uppercase tracking-widest mb-2">
                Total $DEVIO Burned
              </div>
              <div className="text-6xl font-extrabold text-white mb-2">
                {stats
                  ? parseFloat(stats.totalDevioBurned).toLocaleString(
                      undefined,
                      {
                        maximumFractionDigits: 0,
                      },
                    )
                  : "—"}
              </div>
              <div className="text-orange-300 font-semibold text-lg">
                $DEVIO
              </div>
              <div className="text-gray-400 text-sm mt-3">
                Permanently removed from supply via Aerodrome swap-and-burn
              </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
              <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700">
                <div className="text-sm text-gray-400 mb-2">USDC Processed</div>
                <div className="text-2xl font-bold text-white">
                  ${stats?.totalUsdcProcessed ?? "0.00"}
                </div>
                <div className="text-xs text-gray-500 mt-1">
                  Total USDC through flywheel
                </div>
              </div>
              <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700">
                <div className="text-sm text-gray-400 mb-2">Burn Count</div>
                <div className="text-2xl font-bold text-white">
                  {(stats?.burnCount ?? 0).toLocaleString()}
                </div>
                <div className="text-xs text-gray-500 mt-1">
                  Individual burn events
                </div>
              </div>
              <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700">
                <div className="text-sm text-gray-400 mb-2">Burn Rate</div>
                <div className="text-2xl font-bold text-white">
                  {stats ? stats.burnPercentageBps / 100 : 10}%
                </div>
                <div className="text-xs text-gray-500 mt-1">
                  Of each USDC payment ({stats?.burnPercentageBps ?? 1000} bps)
                </div>
              </div>
              <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700">
                <div className="text-sm text-gray-400 mb-2">Burns / Day</div>
                <div className="text-2xl font-bold text-white">
                  {burnsPerDay ?? "—"}
                </div>
                <div className="text-xs text-gray-500 mt-1">
                  Deflationary velocity
                </div>
              </div>
            </div>

            {/* Burn History Table */}
            <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700 mb-8">
              <h2 className="text-xl font-bold text-white mb-4">
                Recent Burns (last 20)
              </h2>
              {burnsLoading ? (
                <div className="text-gray-400 text-center py-8">
                  Loading burn history…
                </div>
              ) : burns.length === 0 ? (
                <div className="text-gray-500 text-center py-8">
                  {FLYWHEEL_ADDRESS
                    ? "No burn events found yet."
                    : "⚠️ Flywheel contract not deployed — configure NEXT_PUBLIC_DEVIO_FLYWHEEL_ADDRESS."}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-gray-400 border-b border-slate-700">
                        <th className="text-left pb-3 pr-4">Tx</th>
                        <th className="text-left pb-3 pr-4">Payer</th>
                        <th className="text-right pb-3 pr-4">USDC</th>
                        <th className="text-right pb-3 pr-4">DEVIO Burned</th>
                        <th className="text-right pb-3">Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {burns.map((burn, idx) => (
                        <tr
                          key={idx}
                          className="border-b border-slate-700/50 hover:bg-slate-700/30 transition"
                        >
                          <td className="py-3 pr-4">
                            <a
                              href={`https://basescan.org/tx/${burn.txHash}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-base-blue hover:underline font-mono text-xs"
                            >
                              {burn.txHash.slice(0, 8)}…{burn.txHash.slice(-6)}
                            </a>
                          </td>
                          <td className="py-3 pr-4 font-mono text-gray-400 text-xs">
                            {burn.payer.slice(0, 6)}…{burn.payer.slice(-4)}
                          </td>
                          <td className="py-3 pr-4 text-right text-green-400">
                            ${burn.usdcAmount}
                          </td>
                          <td className="py-3 pr-4 text-right text-orange-400 font-semibold">
                            🔥 {burn.devioBurned}
                          </td>
                          <td className="py-3 text-right text-gray-500 text-xs">
                            {burn.timestamp
                              ? new Date(burn.timestamp).toLocaleString()
                              : `Block ${burn.blockNumber}`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Contract Info */}
            <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700">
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
                  <span className="text-gray-400">Flywheel Contract</span>
                  {BASESCAN_URL ? (
                    <a
                      href={BASESCAN_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-base-blue hover:underline font-mono text-xs"
                    >
                      {FLYWHEEL_ADDRESS!.slice(0, 10)}…
                      {FLYWHEEL_ADDRESS!.slice(-8)}
                    </a>
                  ) : (
                    <span className="text-yellow-400 text-xs">
                      ⚠️ Not deployed yet
                    </span>
                  )}
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-400">Burn Destination</span>
                  <span className="text-orange-400 font-mono text-xs">
                    0x000000000000000000000000000000000000dead
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-400">Last Burn</span>
                  <span className="text-white font-medium">
                    {stats?.lastBurnTimestamp
                      ? new Date(stats.lastBurnTimestamp).toLocaleString()
                      : "—"}
                  </span>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </PageContainer>
  );
}
