"use client";

import { useState, useEffect, useCallback } from "react";
import PageContainer from "@/app/components/PageContainer";
import StatCard from "@/app/components/StatCard";
import { DEVIO_LINKS } from "@/app/lib/devio-registry";

interface RevenuePayload {
  status: "success" | "error";
  timestamp: string;
  wallet: string;
  chain: string;
  ethBalance: string;
  ethBalanceUsd: number;
  usdcBalance: string;
  usdcBalanceUsd: number;
  dopplerFees: {
    devioClaimable: string;
    devioUsd: number;
    wethClaimable: string;
    wethUsd: number;
    share: string;
  } | null;
  x402Receipts: number;
  recentTransfers: Array<{
    amount: number;
    endpoint: string;
    blockNumber: number;
    txHash: string;
  }>;
  treasury: {
    ethBalance: string;
    ethBalanceUsd: number | null;
    usdcBalance: string;
    usdcBalanceUsd: number;
    totalUsd: number | null;
  };
  claimableFeesUsd: number;
  customerRevenueUsd: null;
  customerRevenueStatus: "unavailable";
  x402ChallengeNetworkLabel: string;
  priceSource: "coingecko" | "dexscreener" | "unavailable";
  /** @deprecated treasury + unclaimed fees; not revenue. */
  estimatedTotalRevenueUsd: number | null;
  message?: string;
}

export default function RevenuePage() {
  const [data, setData] = useState<RevenuePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRevenue = useCallback(() => {
    setError(null);
    return fetch("/api/revenue")
      .then((r) => r.json())
      .then((d: RevenuePayload) => {
        if (d.status === "success") {
          setData(d);
        } else {
          setError((d as any).message || "Failed to load revenue data.");
        }
      })
      .catch(() =>
        setError("Could not reach the API. Check your connection."),
      );
  }, []);

  useEffect(() => {
    fetchRevenue().finally(() => setLoading(false));
    const interval = setInterval(() => fetchRevenue(), 60_000);
    return () => clearInterval(interval);
  }, [fetchRevenue]);

  const fmtUsd = (v: number) => `$${v.toFixed(2)}`;

  return (
    <PageContainer activePage="revenue">
      {/* Header */}
      <section className="pt-32 pb-8 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="inline-flex items-center space-x-2 px-4 py-2 bg-base-blue/10 border border-base-blue/30 rounded-full mb-6">
            <span className="text-base-blue text-sm font-semibold">
              🟦 DEVIO REVENUE DASHBOARD
            </span>
          </div>
          <h2 className="text-4xl font-bold mb-4">
            Revenue{" "}
            <span className="bg-gradient-to-r from-base-blue to-cyan-400 bg-clip-text text-transparent">
              Dashboard
            </span>
          </h2>
          <p className="text-gray-400 text-lg max-w-2xl">
            Live on-chain revenue — x402 payments, Doppler swap fees, and
            treasury balances. Auto-refreshes every 60 seconds from Base
            Mainnet.
          </p>
          {data && (
            <p className="text-gray-600 text-xs mt-3">
              Wallet:{" "}
              <a
                href={`https://basescan.org/address/${data.wallet}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-base-blue hover:underline font-mono"
              >
                {data.wallet.slice(0, 6)}…{data.wallet.slice(-4)}
              </a>{" "}
              · {data.chain}
            </p>
          )}
        </div>
      </section>

      {/* Error banner */}
      {error && (
        <section className="pb-8 px-4">
          <div className="max-w-7xl mx-auto">
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-6 text-red-400 text-sm">
              ⚠️ {error}
            </div>
          </div>
        </section>
      )}

      {/* Stats Cards */}
      <section className="pb-8 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard
              label="Treasury Held"
              emoji="💰"
              borderColor="border-emerald-500/30"
              textColor="text-emerald-400"
              value={
                loading
                  ? "…"
                  : data?.treasury?.totalUsd == null
                    ? "—"
                    : fmtUsd(data.treasury.totalUsd)
              }
            />
            <StatCard
              label="USDC Balance"
              emoji="💵"
              borderColor="border-green-500/30"
              textColor="text-green-400"
              value={
                loading
                  ? "…"
                  : `${parseFloat(data?.usdcBalance ?? "0").toFixed(4)} USDC`
              }
            />
            <StatCard
              label="ETH Balance"
              emoji="⚡"
              borderColor="border-purple-500/30"
              textColor="text-purple-400"
              value={
                loading
                  ? "…"
                  : `${parseFloat(data?.ethBalance ?? "0").toFixed(6)} ETH`
              }
            />
            <StatCard
              label="Claimable Fees"
              emoji="📬"
              borderColor="border-yellow-500/30"
              textColor="text-yellow-400"
              value={
                loading ? "…" : fmtUsd(data?.claimableFeesUsd ?? 0)
              }
            />
          </div>
          {data && (
            <div className="mt-3 space-y-1 text-xs">
              <p className="text-amber-400/80">
                Customer revenue: <span className="font-semibold">unavailable</span> —
                no settlement is attributable to a paid endpoint yet. Treasury
                balances and claimable fees are funds held, not earnings.
              </p>
              <p className="text-gray-600">
                {data.x402Receipts} receipt(s) on-chain · x402 challenges on{" "}
                {data.x402ChallengeNetworkLabel} ·{" "}
                {data.priceSource === "unavailable"
                  ? "ETH unpriced at read time"
                  : `ETH price via ${data.priceSource}`}
              </p>
              <p className="text-gray-600 text-right">
                Updated {new Date(data.timestamp).toLocaleTimeString()}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Doppler Fees Card */}
      {data?.dopplerFees && (
        <section className="pb-8 px-4">
          <div className="max-w-7xl mx-auto">
            <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-8">
              <h3 className="text-xl font-bold mb-6">
                🟦 Doppler Pool Fees ({data.dopplerFees.share})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-slate-900/60 border border-slate-700 rounded-xl p-5">
                  <p className="text-gray-500 text-xs uppercase tracking-wide mb-2">
                    Claimable DEVIO
                  </p>
                  <p className="text-2xl font-bold text-white">
                    {parseFloat(data.dopplerFees.devioClaimable).toLocaleString(
                      "en-US",
                      { maximumFractionDigits: 0 },
                    )}
                  </p>
                  <p className="text-gray-500 text-sm mt-1">
                    ~{fmtUsd(data.dopplerFees.devioUsd)}
                  </p>
                </div>
                <div className="bg-slate-900/60 border border-slate-700 rounded-xl p-5">
                  <p className="text-gray-500 text-xs uppercase tracking-wide mb-2">
                    Claimable WETH
                  </p>
                  <p className="text-2xl font-bold text-purple-400">
                    {parseFloat(data.dopplerFees.wethClaimable).toFixed(8)}
                  </p>
                  <p className="text-gray-500 text-sm mt-1">
                    ~{fmtUsd(data.dopplerFees.wethUsd)}
                  </p>
                </div>
                <div className="bg-slate-900/60 border border-slate-700 rounded-xl p-5">
                  <p className="text-gray-500 text-xs uppercase tracking-wide mb-2">
                    Fee Share
                  </p>
                  <p className="text-2xl font-bold text-emerald-400">
                    {data.dopplerFees.share}
                  </p>
                  <p className="text-gray-500 text-sm mt-1">
                    0.7% swap fee · 95% creator
                  </p>
                </div>
              </div>
              <a
                href={DEVIO_LINKS.dexScreener}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block mt-6 text-sm text-base-blue hover:underline"
              >
                View on DexScreener →
              </a>
            </div>
          </div>
        </section>
      )}

      {/* Recent x402 Payments */}
      <section className="pb-12 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-8">
            <h3 className="text-xl font-bold mb-6">
              📋 Recent x402 Payments
            </h3>

            {loading && (
              <div className="text-gray-500 text-center py-12">
                Loading payment history…
              </div>
            )}

            {!loading &&
            data &&
            (data.recentTransfers.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-gray-500 text-lg">
                  No x402 payments received yet.
                </p>
                <p className="text-gray-600 text-sm mt-2">
                  Payments appear here after the first caller hits a paid
                  endpoint.
                </p>
                <a
                  href={DEVIO_LINKS.bankrProfile}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block mt-4 text-base-blue hover:underline text-sm"
                >
                  View our x402 endpoints on Bankr →
                </a>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-gray-500 text-xs uppercase tracking-wide border-b border-base-blue/10">
                      <th className="text-left py-3 pr-4">Amount</th>
                      <th className="text-left py-3 pr-4">Endpoint</th>
                      <th className="text-left py-3 pr-4">Block</th>
                      <th className="text-left py-3">Tx</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-base-blue/5">
                    {data.recentTransfers.map((tx) => (
                      <tr
                        key={tx.txHash}
                        className="hover:bg-base-blue/5 transition"
                      >
                        <td className="py-3 pr-4 text-green-400 font-bold">
                          +{tx.amount.toFixed(4)} USDC
                        </td>
                        <td className="py-3 pr-4 text-gray-400 font-mono text-xs">
                          {tx.endpoint}
                        </td>
                        <td className="py-3 pr-4 text-gray-500">
                          {tx.blockNumber.toLocaleString()}
                        </td>
                        <td className="py-3">
                          <a
                            href={`https://basescan.org/tx/${tx.txHash}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-base-blue hover:underline font-mono text-xs"
                          >
                            {tx.txHash.slice(0, 8)}…
                            {tx.txHash.slice(-6)}
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* x402 Endpoint Pricing Reference */}
      <section className="pb-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-8">
            <h3 className="text-xl font-bold mb-6">
              💳 x402 Paid Endpoints (5 Live)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
              {[
                {
                  endpoint: "Scam Score API",
                  price: "0.01 USDC",
                  url: "/scam-score",
                },
                {
                  endpoint: "Trading Signals API",
                  price: "0.01 USDC",
                  url: "/trading",
                },
                {
                  endpoint: "Agent Intel API",
                  price: "0.05 USDC",
                  url: "/intel",
                },
                {
                  endpoint: "Social Generate API",
                  price: "0.01 USDC",
                  url: "/social",
                },
                {
                  endpoint: "Agent Directory (Premium)",
                  price: "0.05 USDC",
                  url: "/agents",
                },
              ].map(({ endpoint, price, url }) => (
                <a
                  key={endpoint}
                  href={url}
                  className="flex justify-between items-center border border-base-blue/10 rounded-lg px-4 py-3 hover:bg-base-blue/5 transition group"
                >
                  <span className="text-gray-300 text-xs group-hover:text-white">
                    {endpoint}
                  </span>
                  <span className="text-base-blue font-bold text-xs ml-2">
                    {price}
                  </span>
                </a>
              ))}
            </div>
            <p className="text-gray-600 text-xs mt-4">
              All payments settled on-chain via{" "}
              <a
                href="https://x402.org"
                target="_blank"
                rel="noopener noreferrer"
                className="text-base-blue hover:underline"
              >
                x402 protocol
              </a>{" "}
              on Base · Receipts verified at{" "}
              <a
                href="https://basescan.org/address/0x76d10574bA10975fd3125d22c8d5E5Aa6F928344"
                target="_blank"
                rel="noopener noreferrer"
                className="text-base-blue hover:underline font-mono text-xs"
              >
                0x76d1…8344
              </a>
            </p>
          </div>
        </div>
      </section>
    </PageContainer>
  );
}
