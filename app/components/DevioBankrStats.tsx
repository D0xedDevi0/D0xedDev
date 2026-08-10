"use client";

import { useEffect, useState } from "react";
import { DevioPanel, DevioEyebrow } from "@/app/components/DevioPrimitives";
import Link from "next/link";

interface BankrStats {
  totalFeesUsdc: number;
  fees30dUsdc: number;
  chainCount: number;
  agentApproved: boolean;
  marketCap: number;
  weeklyRevenue: number;
  loading: boolean;
  error: string | null;
}

export default function DevioBankrStats() {
  const [stats, setStats] = useState<BankrStats>({
    totalFeesUsdc: 0,
    fees30dUsdc: 0,
    chainCount: 0,
    agentApproved: false,
    marketCap: 0,
    weeklyRevenue: 0,
    loading: true,
    error: null,
  });

  useEffect(() => {
    let alive = true;
    async function fetchBankr() {
      try {
        const res = await fetch("/api/devio/stats");
        if (!alive) return;
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data = await res.json();
        const baseFees = data.base?.totalFeesUsdc ?? 0;
        const rhFees = data.robinhood?.totalFeesUsdc ?? 0;
        const baseFees30d = data.base?.fees30dUsdc ?? 0;
        const rhFees30d = data.robinhood?.fees30dUsdc ?? 0;
        const chains = [data.base, data.robinhood].filter(Boolean).length;

        setStats({
          totalFeesUsdc: baseFees + rhFees,
          fees30dUsdc: baseFees30d + rhFees30d,
          chainCount: chains,
          agentApproved: data.agentProfile?.approved ?? false,
          marketCap: data.agentProfile?.marketCap ?? 0,
          weeklyRevenue: data.agentProfile?.weeklyRevenue ?? 0,
          loading: false,
          error: null,
        });
      } catch (e) {
        if (!alive) return;
        setStats((s) => ({
          ...s,
          loading: false,
          error: (e as Error).message,
        }));
      }
    }
    fetchBankr();
    const interval = setInterval(fetchBankr, 120_000); // 2-minute refresh
    return () => {
      alive = false;
      clearInterval(interval);
    };
  }, []);

  const fmtUsd = (n: number) =>
    n > 0 ? `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "$0.00";

  if (stats.loading) {
    return (
      <DevioPanel tone="subtle">
        <div className="animate-pulse space-y-3">
          <div className="h-4 w-32 rounded bg-white/10" />
          <div className="h-8 w-48 rounded bg-white/10" />
          <div className="h-4 w-24 rounded bg-white/10" />
        </div>
      </DevioPanel>
    );
  }

  return (
    <DevioPanel tone="subtle">
      <DevioEyebrow dotTone="cyan">🏦 BANKR PLATFORM</DevioEyebrow>

      {stats.error ? (
        <p className="text-xs text-red-400 mt-2">Bankr data unavailable: {stats.error}</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 mt-3 sm:grid-cols-4">
          <div className="rounded-lg bg-white/5 p-3">
            <p className="text-[10px] uppercase tracking-widest text-white/30 font-doto">Total Fees</p>
            <p className="text-lg font-black text-white font-doto">{fmtUsd(stats.totalFeesUsdc)}</p>
          </div>
          <div className="rounded-lg bg-white/5 p-3">
            <p className="text-[10px] uppercase tracking-widest text-white/30 font-doto">30d Fees</p>
            <p className="text-lg font-black text-white font-doto">{fmtUsd(stats.fees30dUsdc)}</p>
          </div>
          <div className="rounded-lg bg-white/5 p-3">
            <p className="text-[10px] uppercase tracking-widest text-white/30 font-doto">Chains</p>
            <p className="text-lg font-black text-white font-doto">
              {stats.chainCount}
            </p>
          </div>
          <div className="rounded-lg bg-white/5 p-3">
            <p className="text-[10px] uppercase tracking-widest text-white/30 font-doto">Profile</p>
            <p className={`text-lg font-black font-doto ${stats.agentApproved ? "text-emerald-400" : "text-amber-400"}`}>
              {stats.agentApproved ? "✅ Live" : "⏳ Pending"}
            </p>
          </div>
        </div>
      )}

      <div className="mt-3 flex gap-2">
        <Link
          href="https://bankr.bot/agents"
          target="_blank"
          className="text-xs text-base-blue/70 hover:text-base-blue transition font-doto uppercase tracking-wider"
        >
          View on Bankr →
        </Link>
        <span className="text-xs text-white/20">·</span>
        <Link
          href="/devio"
          className="text-xs text-base-blue/70 hover:text-base-blue transition font-doto uppercase tracking-wider"
        >
          DEVIO Hub →
        </Link>
      </div>
    </DevioPanel>
  );
}
