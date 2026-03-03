"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import NavBar from "@/app/components/NavBar";

interface FlywheelStats {
  deployed: boolean;
  message?: string;
  contractAddress?: string;
  totalDevioBurned?: string;
  totalUsdcProcessed?: string;
  burnCount?: number;
  burnPercentageBps?: number;
}

export default function BurnDashboardPage() {
  const [stats, setStats] = useState<FlywheelStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchStats();
    const interval = setInterval(fetchStats, 30_000);
    return () => clearInterval(interval);
  }, []);

  async function fetchStats() {
    try {
      const res = await fetch("/api/flywheel/stats");
      const data: FlywheelStats = await res.json();
      setStats(data);
      setError(null);
    } catch (err) {
      setError("Failed to fetch burn stats.");
      console.error("Failed to fetch flywheel stats:", err);
    } finally {
      setLoading(false);
    }
  }

  const burnRatePct =
    stats?.burnPercentageBps != null
      ? (stats.burnPercentageBps / 100).toFixed(1)
      : null;

  const formattedDevioBurned =
    stats?.totalDevioBurned != null
      ? parseFloat(stats.totalDevioBurned).toLocaleString("en-US", {
          maximumFractionDigits: 2,
        })
      : "—";

  const formattedUsdcProcessed =
    stats?.totalUsdcProcessed != null
      ? parseFloat(stats.totalUsdcProcessed).toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : "—";

  const basescanUrl = stats?.contractAddress
    ? `https://basescan.org/address/${stats.contractAddress}`
    : null;

  return (
    <main className="min-h-screen bg-gradient-to-b from-black via-slate-900 to-black">
      {/* Navigation */}
      <NavBar activePage="token" />

      {/* Header */}
      <section className="pt-32 pb-8 px-4">
        <div className="max-w-6xl mx-auto">
          <h1 className="text-4xl font-bold text-white mb-2">
            🔥 $DEVIO Burn Dashboard
          </h1>
          <p className="text-gray-400 mb-2">
            Every x402 payment fuels the deflationary flywheel — $DEVIO is
            bought on Aerodrome and permanently burned.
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
        ) : error ? (
          <div className="text-center text-red-400 py-16">{error}</div>
        ) : !stats?.deployed ? (
          /* Coming Soon placeholder */
          <div className="bg-slate-800/60 rounded-lg p-12 border border-slate-700 text-center">
            <div className="text-6xl mb-4">🔥</div>
            <h2 className="text-2xl font-bold text-white mb-3">Coming Soon</h2>
            <p className="text-gray-400 max-w-lg mx-auto">
              The $DEVIO deflationary flywheel is not yet deployed on Base
              Mainnet. Once live, every x402 API payment will automatically swap
              a percentage of USDC to $DEVIO on Aerodrome and burn it
              permanently — reducing supply with every request.
            </p>
            <div className="mt-6 text-sm text-gray-500">
              {stats?.message && <span>{stats.message}</span>}
            </div>
          </div>
        ) : (
          <>
            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
              <div className="bg-slate-800/60 rounded-lg p-6 border border-orange-500/30">
                <div className="text-sm text-gray-400 mb-2">
                  Total $DEVIO Burned
                </div>
                <div className="text-3xl font-bold text-orange-400">
                  {formattedDevioBurned}
                </div>
                <div className="text-xs text-gray-500 mt-2">
                  DEVIO permanently removed
                </div>
              </div>

              <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700">
                <div className="text-sm text-gray-400 mb-2">
                  Total USDC Processed
                </div>
                <div className="text-3xl font-bold text-white">
                  ${formattedUsdcProcessed}
                </div>
                <div className="text-xs text-gray-500 mt-2">
                  via x402 payments
                </div>
              </div>

              <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700">
                <div className="text-sm text-gray-400 mb-2">
                  Number of Burns
                </div>
                <div className="text-3xl font-bold text-white">
                  {stats.burnCount?.toLocaleString() ?? "0"}
                </div>
                <div className="text-xs text-gray-500 mt-2">
                  successful burn txs
                </div>
              </div>

              <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700">
                <div className="text-sm text-gray-400 mb-2">
                  Current Burn Rate
                </div>
                <div className="text-3xl font-bold text-green-400">
                  {burnRatePct}%
                </div>
                <div className="text-xs text-gray-500 mt-2">
                  of each x402 payment
                </div>
              </div>
            </div>

            {/* Contract Info */}
            <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700 mb-8">
              <h2 className="text-xl font-bold text-white mb-4">
                📋 Flywheel Contract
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
                  {basescanUrl ? (
                    <a
                      href={basescanUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-base-blue hover:underline font-mono text-xs"
                    >
                      {stats.contractAddress!.slice(0, 10)}…
                      {stats.contractAddress!.slice(-8)}
                    </a>
                  ) : (
                    <span className="text-gray-400 font-mono text-xs">
                      {stats.contractAddress}
                    </span>
                  )}
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-400">Mechanism</span>
                  <span className="text-white font-medium">
                    USDC → $DEVIO swap via Aerodrome, then burn
                  </span>
                </div>
                {basescanUrl && (
                  <div className="pt-2">
                    <a
                      href={basescanUrl}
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

            {/* How It Works */}
            <div className="bg-slate-800/60 rounded-lg p-6 border border-slate-700">
              <h2 className="text-xl font-bold text-white mb-4">
                ⚙️ How the Flywheel Works
              </h2>
              <ol className="space-y-3 text-sm text-gray-400 list-decimal list-inside">
                <li>
                  A user pays for a premium API endpoint via the{" "}
                  <span className="text-white font-medium">x402 protocol</span>{" "}
                  in USDC.
                </li>
                <li>
                  The x402 server confirms payment and calls{" "}
                  <code className="text-orange-400 bg-slate-900/60 px-1 rounded">
                    executeBurn()
                  </code>{" "}
                  on the flywheel contract with the payment amount.
                </li>
                <li>
                  The flywheel swaps{" "}
                  <span className="text-white font-medium">{burnRatePct}%</span>{" "}
                  of the USDC to $DEVIO via{" "}
                  <span className="text-white font-medium">
                    Aerodrome Finance
                  </span>{" "}
                  on Base.
                </li>
                <li>
                  The received $DEVIO is permanently{" "}
                  <span className="text-orange-400 font-medium">burned</span>,
                  reducing total supply and creating deflationary pressure.
                </li>
                <li>
                  Every API call = more $DEVIO removed from circulation forever.
                </li>
              </ol>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
