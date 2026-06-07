"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";
import PremiumDataSection from "@/app/components/PremiumDataSection";
import DevioLogoMark from "@/app/components/DevioLogoMark";
import { X402_ENDPOINTS } from "@/lib/x402-config";
import {
  describeSignalFlag,
  explainSignalDecision,
} from "@/app/lib/public-status";
import type {
  PublicTradingSignal,
  TradingSignalsResponse,
  TradingStatsResponse,
} from "@/app/lib/public-status";

type TradingStatsData = TradingStatsResponse["data"];
type TradingSignalIntelData = TradingSignalsResponse["data"];

const STATS_META = [
  {
    key: "totalTrades",
    label: "Total Trades",
    emoji: "📊",
    border: "border-base-blue/30",
    text: "text-base-blue",
    format: (v: number) => v.toString(),
  },
  {
    key: "openPositionCount",
    label: "Open Positions",
    emoji: "📈",
    border: "border-purple-500/30",
    text: "text-purple-400",
    format: (v: number) => v.toString(),
  },
  {
    key: "winRate",
    label: "Win Rate",
    emoji: "🎯",
    border: "border-green-500/30",
    text: "text-green-400",
    format: (v: number) => `${v.toFixed(1)}%`,
  },
  {
    key: "totalPnlEth",
    label: "Total P&L",
    emoji: "💰",
    border: "border-yellow-500/30",
    text: "text-yellow-400",
    format: (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(6)} ETH`,
  },
];

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function formatAge(signal: PublicTradingSignal) {
  if (signal.ageMinutes === null) return "age unknown";
  if (signal.ageMinutes < 60) return `${signal.ageMinutes}m old`;
  return `${Math.round(signal.ageMinutes / 60)}h old`;
}

function outcomeTone(outcome: PublicTradingSignal["outcome"]) {
  if (outcome === "BUY")
    return "border-emerald-400/35 bg-emerald-400/10 text-emerald-200";
  if (outcome === "CAUTION")
    return "border-yellow-400/35 bg-yellow-400/10 text-yellow-100";
  return "border-red-400/35 bg-red-400/10 text-red-200";
}

function shortAddress(value: string) {
  if (!value || value.length < 12) return value;
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

function SignalCard({ signal }: { signal: PublicTradingSignal }) {
  return (
    <div className="rounded-2xl border border-base-blue/15 bg-black/45 p-5 transition hover:border-base-blue/40">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span
          className={cx(
            "rounded-full border px-2 py-1 text-xs font-black uppercase tracking-[0.14em]",
            outcomeTone(signal.outcome),
          )}
        >
          {signal.outcome}
        </span>
        <span className="rounded-full bg-white/10 px-2 py-1 text-xs text-white/60">
          {signal.pair}
        </span>
        <span className="text-xs text-white/35">{formatAge(signal)}</span>
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <p className="text-white/35">Safety</p>
          <p className="text-2xl font-black text-emerald-300">
            {signal.safetyScore}/100
          </p>
        </div>
        <div>
          <p className="text-white/35">Risk</p>
          <p className="text-2xl font-black text-orange-300">
            {signal.riskScore}/100
          </p>
        </div>
        <div>
          <p className="text-white/35">Liquidity</p>
          <p className="font-bold text-white">
            {signal.liquidityEth.toFixed(2)} ETH
          </p>
        </div>
        <div>
          <p className="text-white/35">Pool</p>
          <p className="font-mono text-xs text-white/70">
            {shortAddress(signal.poolAddress)}
          </p>
        </div>
      </div>
      <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-3">
        <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-base-blue-light">
          Why this outcome
        </p>
        <p className="text-sm leading-6 text-white/75">
          {explainSignalDecision(signal)}
        </p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {signal.contractFlags.length === 0 && (
          <span className="rounded-full bg-emerald-400/10 px-2 py-1 text-xs text-emerald-200">
            no active flags
          </span>
        )}
        {signal.contractFlags.map((flag) => (
          <span
            key={flag}
            className="rounded-full border border-orange-400/20 bg-orange-400/10 px-2 py-1 text-xs text-orange-100"
          >
            {describeSignalFlag(flag)}
          </span>
        ))}
      </div>
      <p className="mt-3 font-mono text-[11px] text-white/30">
        token {shortAddress(signal.tokenAddress)}
      </p>
    </div>
  );
}

export default function TradingPage() {
  const [statsData, setStatsData] = useState<TradingStatsData | null>(null);
  const [signalIntel, setSignalIntel] = useState<TradingSignalIntelData | null>(
    null,
  );
  const [cockpitStatus, setCockpitStatus] =
    useState<TradingStatsResponse["status"]>("degraded");
  const [signalStatus, setSignalStatus] =
    useState<TradingSignalsResponse["status"]>("degraded");
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [signalUpdatedAt, setSignalUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = () =>
    fetch("/api/trading/stats")
      .then((r) => r.json())
      .then((d: TradingStatsResponse) => {
        setCockpitStatus(d.status);
        setUpdatedAt(d.updatedAt);
        setStatsData(d.data);
      })
      .catch(() => {});

  const fetchSignals = () =>
    fetch("/api/trading/public-signals")
      .then((r) => r.json())
      .then((d: TradingSignalsResponse) => {
        setSignalStatus(d.status);
        setSignalUpdatedAt(d.updatedAt);
        setSignalIntel(d.data);
      })
      .catch(() => {});

  useEffect(() => {
    Promise.all([fetchStats(), fetchSignals()]).finally(() =>
      setLoading(false),
    );
  }, []);

  const getStatValue = (key: string): number => {
    if (!statsData) return 0;
    if (key === "openPositionCount") return statsData.openPositionCount;
    return (statsData.stats as unknown as Record<string, number>)[key] ?? 0;
  };

  return (
    <PageContainer activePage="trading">
      <section className="px-4 pb-12 pt-32">
        <div className="mx-auto max-w-7xl">
          <div className="mb-6">
            <DevioLogoMark variant="page" subtitle="trading command" />
          </div>
          <div className="mb-6 inline-flex items-center space-x-2 rounded-full border border-base-blue/30 bg-base-blue/10 px-4 py-2">
            <span className="text-sm font-semibold text-base-blue">
              📈 TRADING ENGINE — BASE MAINNET
            </span>
          </div>
          <h2 className="mb-4 text-4xl font-bold">
            Trading{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              Command Center
            </span>
          </h2>
          <p className="max-w-3xl text-lg text-gray-400">
            Public paper-signal intelligence for Base pools: scanner outcomes,
            contract flags, risk posture, and x402 premium unlocks — with live
            execution locked behind safety gates.
          </p>
        </div>
      </section>

      <section className="px-4 pb-12">
        <div className="mx-auto max-w-7xl">
          <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
            {STATS_META.map(({ key, label, emoji, border, text, format }) => (
              <div
                key={key}
                className={`rounded-xl border ${border} bg-black/50 p-5 text-center transition hover:opacity-90`}
              >
                <p className="mb-2 text-2xl">{emoji}</p>
                <p className={`text-3xl font-bold ${text}`}>
                  {loading ? "…" : format(getStatValue(key))}
                </p>
                <p className="mt-1 text-xs uppercase tracking-wide text-gray-500">
                  {label}
                </p>
              </div>
            ))}
          </div>
          <p className="text-right text-xs text-gray-600">
            Free stats · refreshed every 30 s ·{" "}
            {cockpitStatus === "ready"
              ? "x402 synced"
              : "degraded-safe fallback"}
            {updatedAt
              ? ` · updated ${new Date(updatedAt).toLocaleTimeString()}`
              : ""}
          </p>
        </div>
      </section>

      <section className="px-4 pb-12">
        <div className="mx-auto max-w-7xl rounded-3xl border border-base-blue/20 bg-[radial-gradient(circle_at_top_right,rgba(0,82,255,0.18),transparent_36%),rgba(0,0,0,0.55)] p-6">
          <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="mb-2 text-xs font-black uppercase tracking-[0.22em] text-base-blue-light">
                Phase 4 public signal intelligence
              </p>
              <h3 className="text-2xl font-black text-white">
                Scanner Signals, Risk Rails, Paper Performance
              </h3>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-white/55">
                Safe public cockpit: enough signal to build trust, raw premium
                receipts behind x402, and zero live execution hype until audited
                guardrails are verified.
              </p>
            </div>
            <span
              className={cx(
                "rounded-full border px-3 py-2 text-xs font-black uppercase tracking-[0.16em]",
                signalStatus === "ready"
                  ? "border-emerald-400/35 bg-emerald-400/10 text-emerald-200"
                  : "border-orange-400/35 bg-orange-400/10 text-orange-200",
              )}
            >
              {signalStatus === "ready"
                ? "local signals synced"
                : "paper fallback"}
            </span>
          </div>

          <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-5">
            <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
              <p className="text-xs uppercase tracking-wide text-white/35">
                Signals
              </p>
              <p className="text-2xl font-black text-white">
                {signalIntel?.summary.total ?? "—"}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-4">
              <p className="text-xs uppercase tracking-wide text-emerald-200/70">
                Buy
              </p>
              <p className="text-2xl font-black text-emerald-200">
                {signalIntel?.summary.buy ?? "—"}
              </p>
            </div>
            <div className="rounded-2xl border border-yellow-400/20 bg-yellow-400/10 p-4">
              <p className="text-xs uppercase tracking-wide text-yellow-100/70">
                Caution
              </p>
              <p className="text-2xl font-black text-yellow-100">
                {signalIntel?.summary.caution ?? "—"}
              </p>
            </div>
            <div className="rounded-2xl border border-red-400/20 bg-red-400/10 p-4">
              <p className="text-xs uppercase tracking-wide text-red-200/70">
                Blocked
              </p>
              <p className="text-2xl font-black text-red-200">
                {signalIntel?.summary.block ?? "—"}
              </p>
            </div>
            <div className="rounded-2xl border border-base-blue/20 bg-base-blue/10 p-4">
              <p className="text-xs uppercase tracking-wide text-base-blue-light/70">
                Avg Safety
              </p>
              <p className="text-2xl font-black text-base-blue-light">
                {signalIntel?.summary.averageSafetyScore ?? "—"}
              </p>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="grid gap-4 md:grid-cols-2">
              {(signalIntel?.signals ?? []).map((signal) => (
                <SignalCard key={signal.id} signal={signal} />
              ))}
            </div>
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/10 bg-black/35 p-5">
                <h4 className="mb-3 font-black text-white">Safety Rails</h4>
                {[
                  ["Mode", signalIntel?.mode ?? "paper"],
                  [
                    "Live execution",
                    signalIntel?.safety.liveExecutionEnabled
                      ? "enabled"
                      : "disabled",
                  ],
                  [
                    "Kill-switch",
                    signalIntel?.safety.killSwitchEnabled ? "armed" : "unknown",
                  ],
                  [
                    "Max loss",
                    `${signalIntel?.safety.maxLossEth ?? 0.05} ETH/day`,
                  ],
                  [
                    "Max slippage",
                    `${signalIntel?.safety.maxSlippageBps ?? 500} bps`,
                  ],
                  [
                    "Max positions",
                    `${signalIntel?.safety.maxOpenPositions ?? 3}`,
                  ],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex justify-between border-b border-white/10 py-2 text-sm"
                  >
                    <span className="text-white/45">{label}</span>
                    <span className="font-bold text-white/80">{value}</span>
                  </div>
                ))}
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/35 p-5">
                <h4 className="mb-3 font-black text-white">
                  Paper Performance + Lessons
                </h4>
                <div className="mb-3 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-white/[0.04] p-3">
                    <p className="text-white/35">PnL</p>
                    <p className="font-black text-white">
                      {signalIntel?.performance.paperPnlEth.toFixed(4) ??
                        "0.0000"}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/[0.04] p-3">
                    <p className="text-white/35">Win</p>
                    <p className="font-black text-white">
                      {signalIntel?.performance.winRate.toFixed(1) ?? "0.0"}%
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/[0.04] p-3">
                    <p className="text-white/35">Invalid</p>
                    <p className="font-black text-white">
                      {signalIntel?.performance.invalidatedSignals ?? "—"}
                    </p>
                  </div>
                </div>
                <ul className="space-y-2 text-sm text-white/60">
                  {(signalIntel?.performance.lessons ?? []).map((lesson) => (
                    <li
                      key={lesson}
                      className="rounded-xl border border-white/10 bg-white/[0.03] p-3"
                    >
                      {lesson}
                    </li>
                  ))}
                </ul>
              </div>
              <p className="text-xs text-white/30">
                {signalUpdatedAt
                  ? `Signal cockpit updated ${new Date(signalUpdatedAt).toLocaleTimeString()}`
                  : "Signal cockpit syncing…"}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="px-4 pb-12">
        <div className="mx-auto max-w-7xl">
          <div className="rounded-2xl border border-base-blue/20 bg-black/50 p-8">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xl font-bold">⚙️ Engine Configuration</h3>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wide ${cockpitStatus === "ready" ? "border-green-500/30 bg-green-500/10 text-green-300" : "border-orange-400/30 bg-orange-400/10 text-orange-200"}`}
              >
                {cockpitStatus === "ready" ? "signal-ready" : "degraded-safe"}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {[
                { label: "DEX", value: "Aerodrome Finance (Base)" },
                { label: "Scan target", value: "New WETH / USDC pools" },
                { label: "ETH per trade", value: "0.01 ETH (configurable)" },
                { label: "Max slippage", value: "5% (500 bps)" },
                { label: "Take profit", value: "+100% (2×)" },
                { label: "Stop loss", value: "−50%" },
                { label: "Max hold time", value: "30 min" },
                { label: "Max open positions", value: "3" },
                { label: "Daily loss limit", value: "0.05 ETH" },
              ].map(({ label, value }) => (
                <div
                  key={label}
                  className="flex justify-between border-b border-base-blue/10 pb-2"
                >
                  <span className="text-gray-500">{label}</span>
                  <span className="font-medium text-gray-200">{value}</span>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-gray-600">
              All parameters are configurable via environment variables — see{" "}
              <a
                href="https://github.com/BasedNUKEM/D0XEDDEV/blob/main/skills/trading-engine/SKILL.md"
                target="_blank"
                rel="noopener"
                className="text-base-blue hover:underline"
              >
                SKILL.md
              </a>{" "}
              for details.
            </p>
          </div>
        </div>
      </section>

      <section className="px-4 pb-12">
        <div className="mx-auto max-w-7xl">
          <PremiumDataSection<Record<string, unknown>>
            endpoint={X402_ENDPOINTS.TRADING_POSITIONS.path}
            priceUsdc={X402_ENDPOINTS.TRADING_POSITIONS.price}
            title="📈 Open Positions & P&L"
            description="All open and closed positions with full P&L breakdown."
          >
            {(data) => (
              <pre className="max-h-96 overflow-x-auto rounded-xl border border-base-blue/10 bg-black/60 p-4 text-xs text-green-400">
                {JSON.stringify(data, null, 2)}
              </pre>
            )}
          </PremiumDataSection>
        </div>
      </section>

      <section className="px-4 pb-20">
        <div className="mx-auto max-w-7xl">
          <PremiumDataSection<Record<string, unknown>>
            endpoint={X402_ENDPOINTS.TRADING_SIGNALS.path}
            priceUsdc={X402_ENDPOINTS.TRADING_SIGNALS.price}
            title="🔭 Premium Scanner Receipts"
            description="Raw last-10 pool signals with full scanner payloads and safety-score traces."
          >
            {(data) => (
              <pre className="max-h-96 overflow-x-auto rounded-xl border border-base-blue/10 bg-black/60 p-4 text-xs text-green-400">
                {JSON.stringify(data, null, 2)}
              </pre>
            )}
          </PremiumDataSection>
        </div>
      </section>

      <section className="px-4 pb-20">
        <div className="mx-auto max-w-7xl">
          <div className="rounded-2xl border border-base-blue/20 bg-black/50 p-8">
            <h3 className="mb-4 text-xl font-bold">
              🚀 Run the Trading Engine
            </h3>
            <pre className="overflow-x-auto rounded-lg border border-base-blue/20 bg-black/70 p-4 text-sm text-green-400">{`# Dry-run (paper trading — safe default)
npx tsx skills/trading-engine/scripts/start-engine.ts

# Live mode (requires audited guardrails + explicit admin approval)
TRADING_DRY_RUN=false npx tsx skills/trading-engine/scripts/start-engine.ts`}</pre>
            <p className="mt-3 text-xs text-gray-600">
              Always dry-run first. Set{" "}
              <code className="text-base-blue">ALCHEMY_API_KEY</code> and{" "}
              <code className="text-base-blue">TRADING_WALLET_PRIVATE_KEY</code>{" "}
              in your <code className="text-base-blue">.env</code>. Live mode
              stays gated.
            </p>
            <Link
              href="/api"
              className="mt-4 inline-flex rounded-xl border border-base-blue/35 px-4 py-2 text-sm font-bold text-base-blue-light hover:bg-base-blue/10"
            >
              View API catalog →
            </Link>
          </div>
        </div>
      </section>
    </PageContainer>
  );
}
