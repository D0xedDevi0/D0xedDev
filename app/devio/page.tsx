"use client";

import { useEffect, useState } from "react";
import DevioSwapWidget from "@/app/components/DevioSwapWidget";
import DevioFeeDashboard from "@/app/components/DevioFeeDashboard";
import DevioBankrStats from "@/app/components/DevioBankrStats";
import { DevioPanel } from "@/app/components/DevioPrimitives";
import {
  NEW_DEVIO_ADDRESS,
  DEVIO_PAIR_ADDRESS,
  DEVIO_TOTAL_SUPPLY,
  DEVIO_LP_ALLOCATION,
  DEVIO_VESTING_ALLOCATION,
  DEVIO_FEE_RECIPIENT,
  DEVIO_LAUNCH_DATE,
  DEVIO_LINKS,
} from "@/app/lib/devio-registry";

const tokenomics = [
  { label: "Total Supply", value: "100,000,000,000" },
  { label: "LP Allocation", value: "85,000,000,000 (85%)" },
  { label: "Creator Vesting", value: "15,000,000,000 (15%)" },
  { label: "Vesting", value: "1-year · 30d cliff" },
  { label: "Swap Fee", value: "0.7% (95% creator)" },
  { label: "Launch Date", value: DEVIO_LAUNCH_DATE },
];

const holderPerks = [
  { tier: "0 DEVIO", perk: "Public content, Base signals" },
  { tier: "1M+ DEVIO", perk: "Premium scam-score reports" },
  { tier: "10M+ DEVIO", perk: "Trading signals access" },
  { tier: "100M+ DEVIO", perk: "Agent intel + premium directory" },
];

export default function DevioHubPage() {
  const [stats, setStats] = useState<{
    holders?: number;
    txCount?: number;
  }>({});

  useEffect(() => {
    // Quick chain stats fetch — non-blocking, graceful failure
    fetch(
      `https://api.dexscreener.com/latest/dex/pairs/base/${DEVIO_PAIR_ADDRESS}`,
    )
      .then((r) => r.json())
      .then((data) => {
        setStats({
          holders: data.pair?.fdv ? parseInt(data.pair.fdv) : undefined,
          txCount: data.pair?.txns?.h24?.buys != null
            ? data.pair.txns.h24.buys + data.pair.txns.h24.sells
            : undefined,
        });
      })
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Page shell with NavBar padding */}
      <div className="mx-auto max-w-5xl px-4 pb-24 pt-24 sm:px-6">
        {/* Hero */}
        <div className="mb-16 text-center">
          <h1 className="mb-4 text-5xl font-black tracking-[-0.06em] text-white sm:text-7xl [font-family:var(--font-display)]">
            DEVIO
          </h1>
          <p className="mx-auto max-w-xl text-lg leading-relaxed text-white/45">
            The fuel of the D0xedDev agent economy. Powering on-chain intel,
            scam detection, trading signals, and autonomous agent operations
            across Base L2.
          </p>

          {/* Quick links */}
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <a
              href={DEVIO_LINKS.basescan}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-white/55 transition hover:border-white/25 hover:text-white/80 font-doto uppercase tracking-wider"
            >
              🔍 Basescan
            </a>
            <a
              href={DEVIO_LINKS.dexScreener}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-white/55 transition hover:border-white/25 hover:text-white/80 font-doto uppercase tracking-wider"
            >
              📊 DexScreener
            </a>
            <a
              href="https://d0xeddev.com"
              className="inline-flex items-center gap-1.5 rounded-full border border-base-blue/30 bg-base-blue/[0.08] px-3 py-1.5 text-xs text-base-blue-light font-doto uppercase tracking-wider"
            >
              🟦 d0xeddev.com
            </a>
            <a
              href="https://d0xeddev.com/api/trading/public-signals"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-white/55 transition hover:border-white/25 hover:text-white/80 font-doto uppercase tracking-wider"
            >
              🚥 Live Signals
            </a>
          </div>
        </div>

        {/* Swap + Fees Row */}
        <div className="mb-16 grid gap-6 lg:grid-cols-2">
          <DevioSwapWidget />
          <DevioFeeDashboard />
        </div>

        {/* Tokenomics */}
        <section className="mb-16">
          <h2 className="mb-6 text-center text-2xl font-black tracking-[-0.03em] text-white [font-family:var(--font-display)]">
            TOKENOMICS
          </h2>
          <DevioPanel tone="subtle">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {tokenomics.map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-white/8 bg-white/[0.02] px-4 py-4"
                >
                  <p className="mb-1 text-[10px] font-black uppercase tracking-[0.2em] text-white/25 font-doto">
                    {item.label}
                  </p>
                  <p className="text-sm font-bold text-white/80">
                    {item.value}
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-center text-[11px] text-white/25 font-doto">
              Fee recipient:{" "}
              <code className="text-white/45 font-mono">
                {DEVIO_FEE_RECIPIENT.slice(0, 6)}…{DEVIO_FEE_RECIPIENT.slice(-4)}
              </code>
            </p>
          </DevioPanel>
        </section>

        {/* Bankr Stats */}
        <section className="mb-16">
          <h2 className="mb-6 text-center text-2xl font-black tracking-[-0.03em] text-white [font-family:var(--font-display)]">
            BANKR ANALYTICS
          </h2>
          <DevioBankrStats />
        </section>

        {/* Holder Perks */}
        <section className="mb-16">
          <h2 className="mb-6 text-center text-2xl font-black tracking-[-0.03em] text-white [font-family:var(--font-display)]">
            HOLDER PERKS
          </h2>
          <DevioPanel tone="default">
            <div className="space-y-3">
              {holderPerks.map(({ tier, perk }) => (
                <div
                  key={tier}
                  className="flex items-start gap-4 rounded-xl border border-white/8 bg-white/[0.025] px-4 py-3"
                >
                  <span className="mt-0.5 shrink-0 rounded-md bg-base-blue/[0.15] px-2 py-0.5 text-[10px] font-black text-base-blue-light font-doto uppercase tracking-wider">
                    {tier}
                  </span>
                  <span className="text-sm text-white/65">{perk}</span>
                </div>
              ))}
            </div>
            <p className="mt-4 text-center text-[11px] text-white/25 font-doto">
              Token-gating powered by on-chain balance verification · No
              sign-up, just hold
            </p>
          </DevioPanel>
        </section>

        {/* CTA */}
        <div className="text-center">
          <p className="mb-4 text-sm text-white/30 font-doto uppercase tracking-[0.18em]">
            Ready to join the agent economy?
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <a
              href={DEVIO_LINKS.uniswap}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-base-blue px-6 py-3 font-bold text-white transition hover:bg-base-blue-light hover:text-black"
            >
              Buy DEVIO
            </a>
            <a
              href="https://d0xeddev.com"
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-6 py-3 font-bold text-white/70 transition hover:border-white/30 hover:text-white"
            >
              Explore d0xeddev.com
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
