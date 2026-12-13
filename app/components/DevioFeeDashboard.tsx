"use client";

import { useEffect, useState } from "react";
import {
  DevioPanel,
  DevioEyebrow,
  DevioMetricCard,
  DevioAction,
} from "@/app/components/DevioPrimitives";
import type { ReactNode } from "react";

interface RevenueData {
  status: "success" | "error";
  timestamp: string;
  wallet: string;
  chain: string;
  ethBalanceUsd: number;
  usdcBalanceUsd: number;
  dopplerFees: {
    devioClaimable: string;
    devioUsd: number;
    wethClaimable: string;
    wethUsd: number;
    share: string;
  } | null;
  x402Receipts: number;
  treasury?: { totalUsd: number | null };
  claimableFeesUsd?: number;
  customerRevenueUsd?: null;
  x402ChallengeNetworkLabel?: string;
  /** @deprecated treasury + unclaimed fees; not revenue. */
  estimatedTotalRevenueUsd: number | null;
}

function fmtUsd(value: number): string {
  if (value < 0.01) return "$0.00";
  if (value < 1) return `$${value.toFixed(3)}`;
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtEth(value: string): string {
  const n = parseFloat(value);
  if (isNaN(n) || n === 0) return "0";
  return n.toFixed(6);
}

export default function DevioFeeDashboard() {
  const [data, setData] = useState<RevenueData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    async function fetchRevenue() {
      try {
        const res = await fetch("/api/revenue");
        if (!alive) return;
        const json = await res.json();
        if (json.status === "success") setData(json);
        else setError(json.message ?? "Revenue unavailable");
      } catch {
        if (alive) setError("Failed to load revenue data");
      }
    }
    fetchRevenue();
    const interval = setInterval(fetchRevenue, 60_000);
    return () => { alive = false; clearInterval(interval); };
  }, []);

  const loading = !data && !error;

  return (
    <DevioPanel tone="default">
      <div className="flex flex-col gap-4">
        <DevioEyebrow dotTone="green">🟦 LIVE FEE DASHBOARD</DevioEyebrow>

        {loading && (
          <div className="flex items-center justify-center py-12">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-base-blue border-t-transparent" />
            <span className="ml-3 text-sm text-white/50 font-doto uppercase tracking-wider">
              Loading revenue…
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-400/25 bg-red-950/20 px-4 py-3 text-sm text-red-300 font-doto">
            {error}
          </div>
        )}

        {data && data.status === "success" && (
          <div className="space-y-4">
            {/* Doppler Fee Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <DevioMetricCard
                label="DEVIO Fees"
                value={fmtEth(data.dopplerFees?.devioClaimable ?? "0")}
                detail={fmtUsd(data.dopplerFees?.devioUsd ?? 0)}
                tone="green"
                hot={parseFloat(data.dopplerFees?.devioClaimable ?? "0") > 0}
              />
              <DevioMetricCard
                label="WETH Fees"
                value={fmtEth(data.dopplerFees?.wethClaimable ?? "0")}
                detail={fmtUsd(data.dopplerFees?.wethUsd ?? 0)}
                tone="orange"
                hot={parseFloat(data.dopplerFees?.wethClaimable ?? "0") > 0}
              />
              <DevioMetricCard
                label="x402 Receipts"
                value={data.x402Receipts}
                detail="on-chain"
                tone="cyan"
              />
              <DevioMetricCard
                label="Creator Share"
                value={data.dopplerFees?.share ?? "95%"}
                detail="Doppler pool"
                tone="blue"
              />
            </div>

            {/* Treasury strip — deliberately not labelled "revenue": held funds
                and unclaimed fees are not money a customer paid us. */}
            <div className="rounded-xl border border-emerald-400/25 bg-emerald-950/[0.15] px-5 py-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-black uppercase tracking-[0.18em] text-emerald-300/80 font-doto">
                  Treasury + Unclaimed Fees
                </span>
                <span className="text-2xl font-black tracking-tight text-emerald-200">
                  {data.treasury?.totalUsd == null
                    ? "—"
                    : fmtUsd((data.treasury.totalUsd ?? 0) + (data.claimableFeesUsd ?? 0))}
                </span>
              </div>
              <p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-white/35 font-doto">
                Customer revenue: unavailable
                {data.x402ChallengeNetworkLabel ? ` · x402 on ${data.x402ChallengeNetworkLabel}` : ""}
              </p>
            </div>

            {/* Quick action — full fee detail links */}
            <div className="flex items-center gap-3 text-xs text-white/40 font-doto">
              <span>Fee recipient:</span>
              <code className="rounded-md bg-white/5 px-2 py-0.5 text-white/60 font-mono text-[10px]">
                {data.wallet.slice(0, 6)}…{data.wallet.slice(-4)}
              </code>
              <span className="ml-auto">
                Powered by <span className="text-base-blue-light">Bankr</span> ×{" "}
                <span className="text-base-blue-light">Doppler</span>
              </span>
            </div>
          </div>
        )}
      </div>
    </DevioPanel>
  );
}
