"use client";

import { useEffect, useState, useCallback } from "react";
import NavBar from "@/app/components/NavBar";
import AgentDashboardGrid from "@/app/components/AgentDashboardGrid";
import type { AgentStatusCardProps } from "@/app/components/AgentStatusCard";
import type { AgentsStatusResponse } from "@/app/api/agents/status/route";

// ── Helpers ────────────────────────────────────────────────────────────────────

type PulseColor = "green" | "yellow" | "red" | "gray";

function toStatus(s: string | undefined): { label: string; color: PulseColor } {
  switch (s) {
    case "running":
    case "active":
    case "trained":
      return { label: s, color: "green" };
    case "idle":
    case "dry-run":
    case "stopped":
      return { label: s, color: "yellow" };
    case "untrained":
      return { label: "untrained", color: "red" };
    default:
      return { label: s ?? "unknown", color: "gray" };
  }
}

function pct(v: number) {
  return `${(v * 100).toFixed(1)}%`;
}

function buildCards(data: AgentsStatusResponse): AgentStatusCardProps[] {
  const {
    tradingEngine,
    scamDetector,
    socialEngine,
    mlModel,
    securityFramework,
    x402Server,
  } = data.subsystems;

  return [
    {
      name: "Trading Engine",
      icon: "📈",
      ...toStatus(tradingEngine.status),
      statusLabel: toStatus(tradingEngine.status).label,
      pulseColor: toStatus(tradingEngine.status).color,
      metrics: [
        { label: "Open Positions", value: tradingEngine.openPositions },
        { label: "Total Trades", value: tradingEngine.totalTrades },
        { label: "Win Rate", value: `${tradingEngine.winRate.toFixed(1)}%` },
        {
          label: "Total P&L",
          value: `${tradingEngine.totalPnlEth >= 0 ? "+" : ""}${tradingEngine.totalPnlEth.toFixed(6)} ETH`,
        },
      ],
      lastActivity: tradingEngine.lastActivity,
    },
    {
      name: "Scam Detector",
      icon: "🛡️",
      statusLabel: toStatus(scamDetector.status).label,
      pulseColor: toStatus(scamDetector.status).color,
      metrics: [
        { label: "Tokens Analyzed", value: scamDetector.tokensAnalyzed },
        { label: "Blocked", value: scamDetector.blocked },
        { label: "Approved", value: scamDetector.approved },
        { label: "Patterns Loaded", value: scamDetector.patternsLoaded },
      ],
      lastActivity: scamDetector.lastActivity,
    },
    {
      name: "Social Engine",
      icon: "📡",
      statusLabel: toStatus(socialEngine.status).label,
      pulseColor: toStatus(socialEngine.status).color,
      metrics: [
        { label: "Total Posted", value: socialEngine.totalPosted },
        { label: "Posts Queued", value: socialEngine.postsQueued },
      ],
      lastActivity: socialEngine.lastPostTime,
    },
    {
      name: "ML Model",
      icon: "🧠",
      statusLabel: toStatus(mlModel.status).label,
      pulseColor: toStatus(mlModel.status).color,
      metrics: [
        { label: "Version", value: mlModel.modelVersion },
        { label: "Accuracy", value: pct(mlModel.accuracy) },
        { label: "Precision", value: pct(mlModel.precision) },
        { label: "Recall", value: pct(mlModel.recall) },
        { label: "F1", value: pct(mlModel.f1) },
        { label: "Train Samples", value: mlModel.trainSamples },
      ],
      lastActivity: mlModel.lastTrained,
    },
    {
      name: "Security Framework",
      icon: "🔐",
      statusLabel: toStatus(securityFramework.status).label,
      pulseColor: toStatus(securityFramework.status).color,
      metrics: [
        { label: "Threat Level", value: securityFramework.threatLevel },
      ],
      lastActivity: securityFramework.lastScan,
    },
    {
      name: "x402 Server",
      icon: "💳",
      statusLabel: toStatus(x402Server.status).label,
      pulseColor: toStatus(x402Server.status).color,
      metrics: [
        { label: "Endpoints Active", value: x402Server.endpointsActive },
        { label: "Total Revenue", value: `${x402Server.totalRevenue} USDC` },
      ],
      lastActivity: x402Server.lastActivity,
    },
  ];
}

// ── Page ───────────────────────────────────────────────────────────────────────

const REFRESH_INTERVAL_MS = 30_000;

export default function AgentStatusPage() {
  const [cards, setCards] = useState<AgentStatusCardProps[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/agents/status");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: AgentsStatusResponse = await res.json();
      setCards(buildCards(data));
      setLastRefresh(new Date());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, REFRESH_INTERVAL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  return (
    <main className="min-h-screen text-white overflow-x-hidden bg-[#030305]">
      <NavBar />

      {/* Scanlines overlay */}
      <div className="scanlines fixed inset-0 opacity-10 pointer-events-none z-0" />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-28 pb-20">
        {/* ── Header ── */}
        <div className="mb-10">
          <div className="inline-flex items-center gap-2 px-4 py-2 mb-6 rounded-full border border-base-blue/30 bg-base-blue/10">
            <span className="text-base-blue text-sm font-semibold">
              🤖 AGENT STATUS — BASE L2
            </span>
          </div>

          <h1
            className="text-4xl sm:text-5xl font-black tracking-tight mb-3"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Agent{" "}
            <span
              style={{
                background: "var(--cyan-blue)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
            >
              Status Dashboard
            </span>
          </h1>
          <p className="text-white/50 text-base max-w-xl">
            Real-time health &amp; metrics for all D0XEDDEV subsystems.
            Refreshes every 30 seconds.
          </p>
        </div>

        {/* ── Refresh bar ── */}
        <div className="flex items-center justify-between mb-6">
          <p className="text-xs text-white/30">
            {lastRefresh
              ? `Last updated: ${lastRefresh.toLocaleTimeString()}`
              : "Fetching status…"}
          </p>
          <button
            onClick={() => {
              setLoading(true);
              refresh();
            }}
            className="text-xs text-base-blue hover:text-white transition px-3 py-1 rounded-lg border border-base-blue/30 hover:bg-base-blue/10"
          >
            ↻ Refresh
          </button>
        </div>

        {/* ── Error ── */}
        {error && (
          <div className="mb-6 p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-400 text-sm">
            {error}
          </div>
        )}

        {/* ── Grid ── */}
        <AgentDashboardGrid cards={cards} loading={loading} />
      </div>
    </main>
  );
}
