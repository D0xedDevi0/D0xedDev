"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";

interface RevenueTransfer {
  amount: number;
  endpoint: string;
  blockNumber: number;
  txHash: string;
}

interface RevenueData {
  timestamp: string;
  wallet: string;
  network: string;
  balance: {
    eth: string;
    usdc: string;
  };
  revenue: {
    windowBlocks: number;
    windowHours: number;
    total: number;
    transferCount: number;
  };
  recentTransfers: RevenueTransfer[];
}

const STATS_META = [
  {
    key: "usdc",
    label: "USDC Balance",
    emoji: "💵",
    border: "border-green-500/30",
    text: "text-green-400",
    format: (v: string) => `${parseFloat(v).toFixed(4)} USDC`,
  },
  {
    key: "eth",
    label: "ETH Balance",
    emoji: "⚡",
    border: "border-purple-500/30",
    text: "text-purple-400",
    format: (v: string) => `${parseFloat(v).toFixed(6)} ETH`,
  },
  {
    key: "total",
    label: "Revenue (~5.5h)",
    emoji: "💰",
    border: "border-base-blue/30",
    text: "text-base-blue",
    format: (v: number) => `${v.toFixed(4)} USDC`,
  },
  {
    key: "transferCount",
    label: "Payments Received",
    emoji: "📬",
    border: "border-yellow-500/30",
    text: "text-yellow-400",
    format: (v: number) => v.toString(),
  },
];

export default function RevenuePage() {
  const [data, setData] = useState<RevenueData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRevenue = useCallback(() => {
    setError(null);
    return fetch("/api/revenue")
      .then((r) => r.json())
      .then((d) => {
        if (d.status === "success") {
          setData(d.data);
        } else {
          setError(d.message || "Failed to load revenue data.");
        }
      })
      .catch(() =>
        setError("Could not reach the API. Is the x402 server running?"),
      );
  }, []);

  useEffect(() => {
    fetchRevenue().finally(() => setLoading(false));
    // Refresh every 60 seconds
    const interval = setInterval(() => fetchRevenue(), 60_000);
    return () => clearInterval(interval);
  }, [fetchRevenue]);

  const getStatValue = (key: string): string | number => {
    if (!data) return key === "eth" || key === "usdc" ? "0" : 0;
    if (key === "eth") return data.balance.eth;
    if (key === "usdc") return data.balance.usdc;
    if (key === "total") return data.revenue.total;
    if (key === "transferCount") return data.revenue.transferCount;
    return 0;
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
              <Link href="/revenue" className="text-base-blue font-semibold">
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
              <button className="px-4 py-2 bg-base-blue hover:bg-base-blue-dark rounded-lg font-semibold transition glow-base">
                Connect Wallet
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Header */}
      <section className="pt-32 pb-12 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="inline-flex items-center space-x-2 px-4 py-2 bg-base-blue/10 border border-base-blue/30 rounded-full mb-6">
            <span className="text-base-blue text-sm font-semibold">
              💰 x402 REVENUE DASHBOARD
            </span>
          </div>
          <h2 className="text-4xl font-bold mb-4">
            Revenue{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              Dashboard
            </span>
          </h2>
          <p className="text-gray-400 text-lg max-w-2xl">
            Live wallet balance and USDC payment history for x402-gated
            endpoints. Data sourced directly from Base Mainnet via Alchemy.
            Refreshes every 60 seconds.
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
                {data.wallet}
              </a>{" "}
              · {data.network}
            </p>
          )}
        </div>
      </section>

      {/* Stats Cards */}
      <section className="pb-12 px-4">
        <div className="max-w-7xl mx-auto">
          {error ? (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-6 text-red-400 text-sm">
              ⚠️ {error}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {STATS_META.map(({ key, label, emoji, border, text, format }) => (
                <div
                  key={key}
                  className={`bg-black/50 border ${border} rounded-xl p-5 text-center hover:opacity-90 transition`}
                >
                  <p className="text-2xl mb-2">{emoji}</p>
                  <p className={`text-2xl font-bold ${text} break-all`}>
                    {loading
                      ? "…"
                      : (format as (v: string | number) => string)(
                          getStatValue(key),
                        )}
                  </p>
                  <p className="text-gray-500 text-xs uppercase tracking-wide mt-1">
                    {label}
                  </p>
                </div>
              ))}
            </div>
          )}
          {data && (
            <p className="text-gray-600 text-xs text-right mt-2">
              Scanning last {data.revenue.windowBlocks.toLocaleString()} blocks
              (~{data.revenue.windowHours}h) · updated{" "}
              {new Date(data.timestamp).toLocaleTimeString()}
            </p>
          )}
        </div>
      </section>

      {/* Recent Transactions */}
      <section className="pb-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-8">
            <h3 className="text-xl font-bold mb-6">📋 Recent USDC Payments</h3>

            {loading && (
              <div className="text-gray-500 text-center py-12">
                Loading payment history…
              </div>
            )}

            {!loading && error && (
              <div className="text-gray-500 text-center py-12">
                Unable to load transactions. Configure{" "}
                <code className="text-base-blue">ALCHEMY_API_KEY</code> to
                enable live data.
              </div>
            )}

            {!loading &&
              !error &&
              data &&
              data.recentTransfers.length === 0 && (
                <div className="text-gray-500 text-center py-12">
                  No USDC payments received in the last ~
                  {data.revenue.windowHours} hours.
                </div>
              )}

            {!loading && !error && data && data.recentTransfers.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-gray-500 text-xs uppercase tracking-wide border-b border-base-blue/10">
                      <th className="text-left py-3 pr-4">Amount</th>
                      <th className="text-left py-3 pr-4">
                        Estimated Endpoint
                      </th>
                      <th className="text-left py-3 pr-4">Block</th>
                      <th className="text-left py-3">Tx Hash</th>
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
                            {tx.txHash.slice(0, 10)}…{tx.txHash.slice(-6)}
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* x402 Endpoint Pricing Reference */}
      <section className="pb-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-8">
            <h3 className="text-xl font-bold mb-6">💳 x402 Endpoint Pricing</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
              {[
                { endpoint: "GET /api/hub-data", price: "0.01 USDC" },
                { endpoint: "GET /api/agent-intel", price: "0.05 USDC" },
                { endpoint: "GET /api/agents/:id", price: "0.01 USDC" },
                { endpoint: "GET /api/trading/positions", price: "0.02 USDC" },
                { endpoint: "GET /api/trading/signals", price: "0.01 USDC" },
                { endpoint: "GET /api/tasks", price: "0.02 USDC" },
                { endpoint: "GET /api/tasks/:id", price: "0.01 USDC" },
                { endpoint: "POST /api/scam-score", price: "0.01 USDC" },
              ].map(({ endpoint, price }) => (
                <div
                  key={endpoint}
                  className="flex justify-between items-center border-b border-base-blue/10 pb-3"
                >
                  <span className="text-gray-500 font-mono text-xs">
                    {endpoint}
                  </span>
                  <span className="text-base-blue font-bold text-xs ml-2">
                    {price}
                  </span>
                </div>
              ))}
            </div>
            <p className="text-gray-600 text-xs mt-4">
              All payments are settled on-chain in USDC via the{" "}
              <a
                href="https://x402.org"
                target="_blank"
                rel="noopener noreferrer"
                className="text-base-blue hover:underline"
              >
                x402 protocol
              </a>{" "}
              on Base {data?.network ?? "Mainnet"}.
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
