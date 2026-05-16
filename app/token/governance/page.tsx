"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";

const STAKING_ADDRESS = process.env.NEXT_PUBLIC_DEVIO_STAKING_ADDRESS ?? null;
const GOVERNOR_ADDRESS = process.env.NEXT_PUBLIC_DEVIO_GOVERNOR_ADDRESS ?? null;
const TIMELOCK_ADDRESS = process.env.NEXT_PUBLIC_DEVIO_TIMELOCK_ADDRESS ?? null;
const BASESCAN_URL = GOVERNOR_ADDRESS
  ? `https://basescan.org/address/${GOVERNOR_ADDRESS}`
  : null;
const STAKING_BASESCAN_URL = STAKING_ADDRESS
  ? `https://basescan.org/address/${STAKING_ADDRESS}`
  : null;

interface GovernanceStats {
  deployed: boolean;
  staking: {
    totalStaked?: string;
    tier1Threshold?: string;
    tier2Threshold?: string;
    tier3Threshold?: string;
    error?: string;
  };
  governance: {
    proposalCount?: number;
    votingDelay?: number;
    votingPeriod?: number;
    proposalThreshold?: string;
    quorumNumerator?: number;
    error?: string;
  };
}

interface StakingPosition {
  deployed: boolean;
  wallet: string;
  amount: string;
  pendingUnstake: string;
  cooldownEndsAt: number | null;
  boostMultiplier: string;
  boostTier: number;
}

const BOOST_TIER_LABELS: Record<
  number,
  { label: string; color: string; bg: string }
> = {
  0: { label: "No Boost (1×)", color: "text-gray-400", bg: "bg-gray-700/40" },
  1: { label: "Silver (1.5×)", color: "text-blue-300", bg: "bg-blue-900/40" },
  2: { label: "Gold (2×)", color: "text-yellow-300", bg: "bg-yellow-900/40" },
  3: {
    label: "Diamond (3×)",
    color: "text-purple-300",
    bg: "bg-purple-900/40",
  },
};

function formatDevio(raw: string | undefined): string {
  if (!raw) return "—";
  const n = parseFloat(raw);
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function blocksToTime(blocks: number | undefined): string {
  if (!blocks) return "—";
  const seconds = blocks * 2; // ~2s per block on Base L2
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h`;
  return `${Math.round(seconds / 86400)}d`;
}

export default function GovernancePage() {
  const [stats, setStats] = useState<GovernanceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [walletInput, setWalletInput] = useState("");
  const [position, setPosition] = useState<StakingPosition | null>(null);
  const [positionLoading, setPositionLoading] = useState(false);
  const [positionError, setPositionError] = useState<string | null>(null);

  useEffect(() => {
    fetchStats();
    const interval = setInterval(fetchStats, 60000);
    return () => clearInterval(interval);
  }, []);

  async function fetchStats() {
    try {
      const res = await fetch("/api/governance/stats");
      const data = await res.json();
      setStats(data);
    } catch {
      // silently fail — stub data will show
    } finally {
      setLoading(false);
    }
  }

  async function lookupPosition() {
    if (!/^0x[0-9a-fA-F]{40}$/.test(walletInput)) {
      setPositionError("Enter a valid 0x… wallet address.");
      return;
    }
    setPositionLoading(true);
    setPositionError(null);
    setPosition(null);
    try {
      const res = await fetch(`/api/staking/position?wallet=${walletInput}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setPosition(data);
    } catch (err: unknown) {
      setPositionError(
        err instanceof Error ? err.message : "Failed to fetch position.",
      );
    } finally {
      setPositionLoading(false);
    }
  }

  const isDeployed = stats?.deployed ?? false;

  return (
    <PageContainer activePage="token">
      {/* Header */}
      <section className="pt-32 pb-8 px-4">
        <div className="max-w-6xl mx-auto">
          <h1 className="text-4xl font-bold text-white mb-2">
            🏛️ Governance & Staking
          </h1>
          <p className="text-gray-400 mb-4">
            DAO voting and $DEVIO staking boost layer
          </p>
          <div className="flex gap-4 text-sm flex-wrap">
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
              className="text-base-blue font-semibold"
            >
              Governance
            </Link>
            <Link
              href="/token/burns"
              className="text-gray-400 hover:text-base-blue transition"
            >
              Burns 🔥
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 pb-16">
        {/* Deployment status banner */}
        {!loading && !isDeployed && (
          <div className="mb-8 flex items-center gap-3 px-5 py-4 rounded-lg border border-orange-500/40 bg-orange-500/10">
            <span className="w-2.5 h-2.5 rounded-full bg-orange-400 animate-pulse flex-shrink-0" />
            <div>
              <span className="text-orange-400 font-semibold text-sm">
                Contracts pending deployment —{" "}
              </span>
              <span className="text-gray-400 text-sm">
                DevioGovernor and DevioStaking will be deployed on Base Mainnet
                as part of Phase 17. Stats below show expected parameters.
              </span>
            </div>
          </div>
        )}

        {/* ── Stats row ── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {[
            {
              icon: "📦",
              title: "Total Staked",
              value: loading
                ? "…"
                : formatDevio(stats?.staking.totalStaked) + " DEVIO",
              sub: "Locked in DevioStaking",
            },
            {
              icon: "🗳️",
              title: "Voting Period",
              value: loading
                ? "…"
                : blocksToTime(stats?.governance.votingPeriod ?? 50400),
              sub: `${(stats?.governance.votingPeriod ?? 50400).toLocaleString()} blocks`,
            },
            {
              icon: "⚡",
              title: "Proposal Threshold",
              value: loading
                ? "…"
                : formatDevio(stats?.governance.proposalThreshold ?? "100000") +
                  " DEVIO",
              sub: "Min tokens to propose",
            },
            {
              icon: "🎯",
              title: "Quorum",
              value: loading
                ? "…"
                : `${stats?.governance.quorumNumerator ?? 4}%`,
              sub: "Of total $DEVIO supply",
            },
          ].map((card, idx) => (
            <div
              key={idx}
              className="bg-slate-800/60 rounded-lg p-5 border border-slate-700"
            >
              <div className="text-2xl mb-2">{card.icon}</div>
              <div className="text-xs text-gray-400 mb-1">{card.title}</div>
              <div className="text-xl font-bold text-white">{card.value}</div>
              <div className="text-xs text-gray-500 mt-1">{card.sub}</div>
            </div>
          ))}
        </div>

        {/* ── Two-column layout: Staking left, Governance right ── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          {/* ── Staking panel ── */}
          <div className="bg-slate-800/60 rounded-xl p-6 border border-slate-700">
            <h2 className="text-xl font-bold text-white mb-1">
              🥩 $DEVIO Staking
            </h2>
            <p className="text-sm text-gray-400 mb-5">
              Stake $DEVIO to boost your agent&apos;s visibility in the Hub
              registry. Higher stakes unlock larger boost multipliers.
            </p>

            {/* Boost tier table */}
            <div className="space-y-2 mb-6">
              {[
                { range: "< 1,000 DEVIO", boost: "1×", color: "text-gray-400" },
                {
                  range: "1,000 – 9,999 DEVIO",
                  boost: "1.5×",
                  color: "text-blue-300",
                },
                {
                  range: "10,000 – 99,999 DEVIO",
                  boost: "2×",
                  color: "text-yellow-300",
                },
                {
                  range: "≥ 100,000 DEVIO",
                  boost: "3×",
                  color: "text-purple-300",
                },
              ].map((row, i) => (
                <div
                  key={i}
                  className="flex justify-between items-center px-4 py-2 bg-slate-900/60 rounded text-sm"
                >
                  <span className="text-gray-300">{row.range}</span>
                  <span className={`font-bold ${row.color}`}>
                    Boost {row.boost}
                  </span>
                </div>
              ))}
            </div>

            {/* Cooldown notice */}
            <div className="flex gap-2 items-start p-3 rounded bg-slate-900/60 border border-slate-700 text-xs text-gray-400">
              <span className="mt-0.5">⏱️</span>
              <span>
                Unstaking requires a{" "}
                <strong className="text-white">7-day cooldown</strong>. Call{" "}
                <code className="bg-slate-700 px-1 rounded">startUnstake</code>{" "}
                on-chain to begin, then{" "}
                <code className="bg-slate-700 px-1 rounded">unstake</code> after
                7 days.
              </span>
            </div>

            {/* Contract links */}
            {STAKING_ADDRESS && (
              <div className="mt-4 pt-4 border-t border-slate-700 text-xs text-gray-500">
                <div className="flex justify-between">
                  <span>Contract</span>
                  <a
                    href={STAKING_BASESCAN_URL!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-base-blue hover:underline font-mono"
                  >
                    {STAKING_ADDRESS.slice(0, 8)}…{STAKING_ADDRESS.slice(-6)}
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* ── Governance panel ── */}
          <div className="bg-slate-800/60 rounded-xl p-6 border border-slate-700">
            <h2 className="text-xl font-bold text-white mb-1">
              🗳️ DAO Governance
            </h2>
            <p className="text-sm text-gray-400 mb-5">
              $DEVIO holders vote on protocol changes: flywheel burn parameters,
              treasury allocation, and agent registry policies.
            </p>

            {/* Parameter list */}
            <div className="space-y-2 mb-6">
              {[
                {
                  label: "Voting Delay",
                  value: blocksToTime(stats?.governance.votingDelay ?? 1),
                  sub: "After proposal created",
                },
                {
                  label: "Voting Period",
                  value: blocksToTime(stats?.governance.votingPeriod ?? 50400),
                  sub: "~7 days on Base",
                },
                {
                  label: "Proposal Min.",
                  value:
                    formatDevio(
                      stats?.governance.proposalThreshold ?? "100000",
                    ) + " DEVIO",
                  sub: "Min to submit a proposal",
                },
                {
                  label: "Quorum",
                  value: `${stats?.governance.quorumNumerator ?? 4}% of supply`,
                  sub: "Required for passage",
                },
                {
                  label: "Timelock Delay",
                  value: "48 hours",
                  sub: "Delay before execution",
                },
              ].map((row, i) => (
                <div
                  key={i}
                  className="flex justify-between items-center px-4 py-2 bg-slate-900/60 rounded text-sm"
                >
                  <div>
                    <div className="text-gray-300">{row.label}</div>
                    <div className="text-xs text-gray-500">{row.sub}</div>
                  </div>
                  <span className="font-bold text-white">
                    {loading ? "…" : row.value}
                  </span>
                </div>
              ))}
            </div>

            {/* Contract links */}
            {GOVERNOR_ADDRESS ? (
              <div className="pt-4 border-t border-slate-700 text-xs text-gray-500 space-y-1">
                <div className="flex justify-between">
                  <span>Governor</span>
                  <a
                    href={BASESCAN_URL!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-base-blue hover:underline font-mono"
                  >
                    {GOVERNOR_ADDRESS.slice(0, 8)}…{GOVERNOR_ADDRESS.slice(-6)}
                  </a>
                </div>
                {TIMELOCK_ADDRESS && (
                  <div className="flex justify-between">
                    <span>Timelock</span>
                    <a
                      href={`https://basescan.org/address/${TIMELOCK_ADDRESS}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-base-blue hover:underline font-mono"
                    >
                      {TIMELOCK_ADDRESS.slice(0, 8)}…
                      {TIMELOCK_ADDRESS.slice(-6)}
                    </a>
                  </div>
                )}
              </div>
            ) : (
              <div className="pt-4 border-t border-slate-700 text-xs text-yellow-400">
                ⚠️ Governor not yet deployed — deploy with{" "}
                <code className="bg-slate-700 px-1 rounded">
                  scripts/deploy-governor.js
                </code>
              </div>
            )}
          </div>
        </div>

        {/* ── Staking position lookup ── */}
        <div className="bg-slate-800/60 rounded-xl p-6 border border-slate-700 mb-8">
          <h2 className="text-xl font-bold text-white mb-1">
            🔍 Check Your Staking Position
          </h2>
          <p className="text-sm text-gray-400 mb-4">
            Enter your wallet address to see your current stake, boost tier, and
            cooldown status.
          </p>

          <div className="flex gap-3 mb-4">
            <input
              type="text"
              placeholder="0x..."
              value={walletInput}
              onChange={(e) => setWalletInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && lookupPosition()}
              className="flex-1 bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-base-blue font-mono"
            />
            <button
              onClick={lookupPosition}
              disabled={positionLoading}
              className="px-5 py-2 bg-base-blue hover:bg-base-blue-dark disabled:opacity-50 text-white font-bold rounded-lg text-sm transition"
            >
              {positionLoading ? "…" : "Look up"}
            </button>
          </div>

          {positionError && (
            <div className="text-red-400 text-sm mb-3">⚠️ {positionError}</div>
          )}

          {position && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-slate-900/60 rounded-lg p-4 border border-slate-700">
                <div className="text-xs text-gray-400 mb-1">Staked</div>
                <div className="text-lg font-bold text-white">
                  {formatDevio(position.amount)}
                </div>
                <div className="text-xs text-gray-500">DEVIO</div>
              </div>
              <div className="bg-slate-900/60 rounded-lg p-4 border border-slate-700">
                <div className="text-xs text-gray-400 mb-1">
                  Pending Unstake
                </div>
                <div className="text-lg font-bold text-white">
                  {formatDevio(position.pendingUnstake)}
                </div>
                <div className="text-xs text-gray-500">
                  {position.cooldownEndsAt
                    ? new Date(position.cooldownEndsAt * 1000) > new Date()
                      ? `Unlocks ${new Date(position.cooldownEndsAt * 1000).toLocaleDateString()}`
                      : "Ready to withdraw"
                    : "No cooldown active"}
                </div>
              </div>
              <div
                className={`rounded-lg p-4 border border-slate-700 ${BOOST_TIER_LABELS[position.boostTier].bg}`}
              >
                <div className="text-xs text-gray-400 mb-1">Boost Tier</div>
                <div
                  className={`text-lg font-bold ${BOOST_TIER_LABELS[position.boostTier].color}`}
                >
                  {BOOST_TIER_LABELS[position.boostTier].label}
                </div>
                <div className="text-xs text-gray-500">Registry multiplier</div>
              </div>
              <div className="bg-slate-900/60 rounded-lg p-4 border border-slate-700">
                <div className="text-xs text-gray-400 mb-1">Multiplier</div>
                <div className="text-lg font-bold text-white">
                  {position.boostMultiplier}×
                </div>
                <div className="text-xs text-gray-500">Visibility boost</div>
              </div>
            </div>
          )}
        </div>

        {/* ── How to participate ── */}
        <div className="bg-slate-800/60 rounded-xl p-6 border border-slate-700">
          <h2 className="text-xl font-bold text-white mb-4">
            📋 How to Participate
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            {[
              {
                step: "1",
                title: "Stake $DEVIO",
                desc: "Call stake() on DevioStaking with your DEVIO tokens. Your boost multiplier activates immediately and is applied to your agent's registry ranking.",
                color: "border-blue-500/40",
              },
              {
                step: "2",
                title: "Delegate Votes",
                desc: "Call delegate(yourAddress) on the DEVIO token contract to activate your governance voting power. You can also delegate to a trusted representative.",
                color: "border-yellow-500/40",
              },
              {
                step: "3",
                title: "Vote on Proposals",
                desc: "When proposals are active, call castVote() on DevioGovernor. Approved proposals queue in the 48-hour timelock before execution.",
                color: "border-purple-500/40",
              },
            ].map((item) => (
              <div
                key={item.step}
                className={`p-4 rounded-lg border ${item.color} bg-slate-900/40`}
              >
                <div className="w-7 h-7 rounded-full bg-base-blue flex items-center justify-center text-white font-bold text-xs mb-3">
                  {item.step}
                </div>
                <h3 className="font-bold text-white mb-2">{item.title}</h3>
                <p className="text-gray-400">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
