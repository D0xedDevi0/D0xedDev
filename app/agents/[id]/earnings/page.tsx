"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

interface Payout {
  id: string;
  amount: number;
  token: string;
  endpoint: string;
  status: string;
  payoutHash: string | null;
  createdAt: string;
}

interface AgentEarnings {
  agentId: string;
  agentName: string;
  wallet: string;
  totalEarnings: number;
  lifetimePayments: number;
  avgCommissionPerPayment: number;
  pendingBatchAmount: number;
  pendingBatchCount: number;
  recentPayouts: Payout[];
}

const STATUS_BADGE: Record<string, string> = {
  paid: "bg-green-500/20 border-green-500/40 text-green-400",
  queued: "bg-yellow-500/20 border-yellow-500/40 text-yellow-400",
  pending: "bg-blue-500/20 border-blue-500/40 text-blue-400",
  dust_skipped: "bg-gray-500/20 border-gray-500/40 text-gray-400",
};

function Stat({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="bg-black/50 border border-base-blue/20 rounded-xl p-6">
      <p className="text-gray-400 text-sm mb-1">{label}</p>
      <p className="text-3xl font-bold text-white">{value}</p>
      {sub && <p className="text-gray-500 text-xs mt-1">{sub}</p>}
    </div>
  );
}

export default function AgentEarningsPage() {
  const params = useParams<{ id: string }>();
  const agentId = params?.id;

  const [earnings, setEarnings] = useState<AgentEarnings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchEarnings = useCallback(() => {
    if (!agentId) return;
    const apiBase =
      process.env.NEXT_PUBLIC_X402_SERVER_URL ?? "http://localhost:4020";
    fetch(`${apiBase}/api/agents/${agentId}/earnings`)
      .then((r) => r.json())
      .then((d) => {
        if (d.status === "success") {
          setEarnings(d.data);
          setError(null);
        } else {
          setError(d.message ?? "Failed to load earnings.");
        }
      })
      .catch(() =>
        setError("Could not reach the API. Is the x402 server running?"),
      )
      .finally(() => setLoading(false));
  }, [agentId]);

  // Initial fetch + auto-refresh every 60 seconds
  useEffect(() => {
    fetchEarnings();
    const interval = setInterval(fetchEarnings, 60_000);
    return () => clearInterval(interval);
  }, [fetchEarnings]);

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
                href="/revenue"
                className="text-gray-300 hover:text-base-blue transition"
              >
                Revenue
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Header */}
      <section className="pt-32 pb-8 px-4">
        <div className="max-w-5xl mx-auto">
          <Link
            href="/agents"
            className="text-gray-500 hover:text-base-blue text-sm transition mb-6 inline-block"
          >
            ← Back to Agents
          </Link>
          <div className="inline-flex items-center space-x-2 px-4 py-2 bg-base-blue/10 border border-base-blue/30 rounded-full mb-4">
            <span className="text-base-blue text-sm font-semibold">
              💰 AGENT EARNINGS — BASE L2
            </span>
          </div>
          <h2 className="text-4xl font-bold mb-2">
            {earnings ? (
              <>
                {earnings.agentName}{" "}
                <span className="bg-gradient-base bg-clip-text text-transparent">
                  Earnings
                </span>
              </>
            ) : (
              <span className="bg-gradient-base bg-clip-text text-transparent">
                Agent Earnings
              </span>
            )}
          </h2>
          {earnings && (
            <p className="text-gray-500 font-mono text-sm">
              {earnings.wallet.slice(0, 6)}…{earnings.wallet.slice(-4)}
            </p>
          )}
        </div>
      </section>

      {/* Content */}
      <section className="pb-20 px-4">
        <div className="max-w-5xl mx-auto">
          {loading ? (
            <div className="text-center py-20 text-gray-500">
              Loading earnings…
            </div>
          ) : error ? (
            <div className="text-center py-20">
              <p className="text-5xl mb-4">⚠️</p>
              <p className="text-red-400">{error}</p>
            </div>
          ) : earnings ? (
            <>
              {/* Stats grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
                <Stat
                  label="Total Earned"
                  value={`${earnings.totalEarnings.toFixed(6)} USDC`}
                  sub="Lifetime commissions"
                />
                <Stat
                  label="Payments Received"
                  value={String(earnings.lifetimePayments)}
                  sub="x402 payment events"
                />
                <Stat
                  label="Avg Commission"
                  value={`${earnings.avgCommissionPerPayment.toFixed(6)} USDC`}
                  sub="Per payment event"
                />
                <Stat
                  label="Pending (Batch)"
                  value={`${earnings.pendingBatchAmount.toFixed(6)} USDC`}
                  sub={`${earnings.pendingBatchCount} queued — paid 2 AM daily`}
                />
              </div>

              {/* Recent payouts */}
              <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-6">
                <h3 className="text-xl font-bold mb-4">Recent Payouts</h3>
                {earnings.recentPayouts.length === 0 ? (
                  <p className="text-gray-500 text-sm">No payouts yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-gray-500 border-b border-base-blue/10">
                          <th className="text-left pb-3 pr-4">Endpoint</th>
                          <th className="text-left pb-3 pr-4">Amount</th>
                          <th className="text-left pb-3 pr-4">Status</th>
                          <th className="text-left pb-3 pr-4">Tx Hash</th>
                          <th className="text-left pb-3">Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {earnings.recentPayouts.map((p) => (
                          <tr
                            key={p.id}
                            className="border-b border-base-blue/5 hover:bg-base-blue/5 transition"
                          >
                            <td className="py-3 pr-4 font-mono text-gray-300">
                              {p.endpoint}
                            </td>
                            <td className="py-3 pr-4 text-base-blue font-semibold">
                              {p.amount.toFixed(6)} {p.token}
                            </td>
                            <td className="py-3 pr-4">
                              <span
                                className={`px-2 py-0.5 border rounded-full text-xs font-semibold uppercase ${
                                  STATUS_BADGE[p.status] ?? STATUS_BADGE.pending
                                }`}
                              >
                                {p.status.replace("_", " ")}
                              </span>
                            </td>
                            <td className="py-3 pr-4">
                              {p.payoutHash ? (
                                <a
                                  href={`https://basescan.org/tx/${p.payoutHash}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-mono text-base-blue hover:underline text-xs"
                                  title={p.payoutHash}
                                >
                                  {p.payoutHash.slice(0, 8)}…
                                  {p.payoutHash.slice(-6)}
                                </a>
                              ) : (
                                <span className="text-gray-600 text-xs">—</span>
                              )}
                            </td>
                            <td className="py-3 text-gray-500 text-xs">
                              {new Date(p.createdAt).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <p className="text-gray-600 text-xs mt-4 text-center">
                Auto-refreshes every 60 seconds · All payouts verified on{" "}
                <a
                  href="https://basescan.org"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-base-blue hover:underline"
                >
                  Basescan
                </a>
              </p>
            </>
          ) : null}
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
            href="/agents"
            className="text-gray-400 hover:text-base-blue transition"
          >
            ← Back to Agents
          </Link>
        </div>
      </footer>
    </main>
  );
}
