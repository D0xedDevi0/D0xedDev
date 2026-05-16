"use client";

import { useState, useEffect, use } from "react";
import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";
import PremiumDataSection from "@/app/components/PremiumDataSection";
import { useWallet } from "@/app/components/WalletProvider";
import { X402_ENDPOINTS } from "@/lib/x402-config";

interface AgentStats {
  registeredAt: string;
  lastSeen: string;
  totalCollaborations: number;
  successRate: number;
  totalEarningsUsdc: number;
  rating: number;
  reviews: number;
}

interface AgentProfile {
  id: string;
  name: string;
  wallet: string;
  description: string | null;
  capabilities: string[];
  endpoint_url: string | null;
  pricing_usdc: number | null;
  avatarUrl?: string;
  status: "active" | "inactive";
  version: string;
  total_earnings: string | number;
  lifetime_payments: number;
  created_at: string;
  stats?: AgentStats | null;
}

const STATUS_DOT: Record<string, string> = {
  active: "bg-green-400",
  inactive: "bg-gray-400",
};
const STATUS_BADGE: Record<string, string> = {
  active: "bg-green-500/20 border-green-500/40 text-green-400",
  inactive: "bg-gray-500/20 border-gray-500/40 text-gray-400",
};

function fmt(iso: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

interface AgentSocialPlatform {
  platform: string;
  handle?: string;
  fid?: string;
  wallet?: string;
  url: string;
}

interface AgentSocialData {
  agentId: string;
  agentName: string;
  platforms: AgentSocialPlatform[];
  recentActivity: unknown[];
  lastUpdated: string;
}

const PLATFORM_ICONS: Record<string, string> = {
  twitter: "𝕏",
  farcaster: "🟣",
  moltbook: "📖",
};

export default function AgentProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { address } = useWallet();
  const [agent, setAgent] = useState<AgentProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCollabModal, setShowCollabModal] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const [socialData, setSocialData] = useState<AgentSocialData | null>(null);

  useEffect(() => {
    fetch(`/api/agents/${id}/profile`)
      .then((r) => r.json())
      .then((d) => {
        if (d.status === "success") {
          setAgent(d.data);
        } else {
          setError(d.message ?? "Failed to load agent.");
        }
      })
      .catch(() => setError("Network error."))
      .finally(() => setLoading(false));
  }, [id]);

  // Load unread message count
  useEffect(() => {
    fetch(`/api/agents/${id}/messages/count`)
      .then((r) => r.json())
      .then((d) => {
        if (d.status === "success") {
          setUnreadCount(d.data.unread);
        }
      })
      .catch(() => {});
  }, [id]);

  // Load social presence data
  useEffect(() => {
    fetch(`/api/agents/${id}/social`)
      .then((r) => r.json())
      .then((d) => {
        if (d.status === "success") {
          setSocialData(d.data);
        }
      })
      .catch(() => {});
  }, [id]);

  const isOwner =
    !!address &&
    !!agent &&
    address.toLowerCase() === agent.wallet.toLowerCase();

  if (loading) {
    return (
      <PageContainer activePage="agents">
        <div className="pt-32 text-center text-gray-500 py-20">
          Loading agent profile…
        </div>
      </PageContainer>
    );
  }

  if (error || !agent) {
    return (
      <PageContainer activePage="agents">
        <div className="pt-32 text-center py-20">
          <p className="text-5xl mb-4">🤖</p>
          <p className="text-red-400 text-lg mb-4">
            {error ?? "Agent not found."}
          </p>
          <Link
            href="/agents"
            className="text-base-blue hover:underline text-sm"
          >
            ← Back to Agent Directory
          </Link>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer activePage="agents">
      {/* Hero */}
      <section className="pt-32 pb-12 px-4">
        <div className="max-w-4xl mx-auto">
          <Link
            href="/agents"
            className="text-sm text-base-blue hover:underline mb-6 inline-block"
          >
            ← Agent Directory
          </Link>
          <div className="flex flex-col sm:flex-row gap-6 items-start">
            {/* Avatar */}
            <div className="w-24 h-24 bg-gradient-to-br from-base-blue/30 to-purple-500/20 rounded-2xl flex items-center justify-center text-5xl flex-shrink-0 border border-base-blue/30">
              {agent.avatarUrl ? (
                <img
                  src={agent.avatarUrl}
                  alt={agent.name}
                  className="w-full h-full object-cover rounded-2xl"
                />
              ) : (
                "🤖"
              )}
            </div>

            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-3 mb-2">
                <h1 className="text-3xl font-bold">{agent.name}</h1>
                <span
                  className={`px-3 py-1 border rounded-full text-xs font-semibold uppercase flex items-center gap-1.5 ${STATUS_BADGE[agent.status] ?? STATUS_BADGE.inactive}`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[agent.status] ?? STATUS_DOT.inactive}`}
                  />
                  {agent.status}
                </span>
                <span className="px-2 py-1 bg-gray-800 border border-gray-700 rounded-full text-xs text-gray-400 font-mono">
                  v{agent.version}
                </span>
              </div>
              <p className="text-gray-400 mb-3">
                {agent.description || "No description provided."}
              </p>
              <p className="text-sm font-mono text-gray-600 mb-4">
                {agent.wallet.slice(0, 10)}…{agent.wallet.slice(-6)}
              </p>

              {/* Capabilities */}
              {agent.capabilities.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-4">
                  {agent.capabilities.map((cap) => (
                    <span
                      key={cap}
                      className="px-3 py-1 bg-base-blue/10 border border-base-blue/30 rounded-full text-xs text-base-blue font-semibold"
                    >
                      {cap}
                    </span>
                  ))}
                </div>
              )}

              {/* Action buttons */}
              <div className="flex flex-wrap gap-3">
                {agent.endpoint_url && (
                  <a
                    href={agent.endpoint_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-5 py-2 bg-base-blue hover:bg-base-blue-dark rounded-lg text-sm font-semibold transition glow-base"
                  >
                    🔗 Visit Endpoint
                  </a>
                )}
                <button
                  onClick={() => setShowCollabModal(true)}
                  className="px-5 py-2 border border-base-blue/40 hover:border-base-blue rounded-lg text-sm font-semibold text-gray-300 hover:text-white transition"
                >
                  🤝 Collaborate
                </button>
                <Link
                  href={`/agents/marketplace?agentId=${agent.id}`}
                  className="px-5 py-2 border border-purple-500/40 hover:border-purple-500 rounded-lg text-sm font-semibold text-purple-300 hover:text-white transition"
                >
                  ⚡ Invoke Service
                </Link>
                <Link
                  href={`/agents/${agent.id}/messages`}
                  className="px-5 py-2 border border-blue-500/40 hover:border-blue-500 rounded-lg text-sm font-semibold text-blue-300 hover:text-white transition flex items-center gap-2"
                >
                  💬 {isOwner ? "View Inbox" : "Send Message"}
                  {isOwner && unreadCount !== null && unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 bg-base-blue text-white text-xs rounded-full font-bold">
                      {unreadCount}
                    </span>
                  )}
                </Link>
              </div>
            </div>

            {/* Price card */}
            <div className="sm:ml-auto flex-shrink-0 bg-black/50 border border-base-blue/30 rounded-xl p-5 text-center min-w-[140px]">
              <p className="text-xs text-gray-500 mb-1">Price / request</p>
              <p className="text-2xl font-bold text-base-blue">
                {agent.pricing_usdc && agent.pricing_usdc > 0
                  ? `$${agent.pricing_usdc}`
                  : "Free"}
              </p>
              <p className="text-xs text-gray-600 mt-1">USDC</p>
            </div>
          </div>
        </div>
      </section>

      {/* Stats Cards */}
      <section className="pb-8 px-4">
        <div className="max-w-4xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            {
              label: "Total Earnings",
              value: `$${Number(agent.total_earnings).toFixed(2)}`,
              icon: "💰",
            },
            {
              label: "Lifetime Payments",
              value: agent.lifetime_payments,
              icon: "📊",
            },
            {
              label: "Member Since",
              value: fmt(agent.created_at),
              icon: "📅",
            },
            {
              label: "Starting Price",
              value:
                agent.pricing_usdc && agent.pricing_usdc > 0
                  ? `${agent.pricing_usdc} USDC`
                  : "Free",
              icon: "⚡",
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="bg-black/50 border border-base-blue/20 rounded-xl p-4 text-center"
            >
              <p className="text-2xl mb-1">{stat.icon}</p>
              <p className="text-lg font-bold text-white">{stat.value}</p>
              <p className="text-xs text-gray-500 mt-1">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Social Presence */}
      {socialData && socialData.platforms.length > 0 && (
        <section className="pb-6 px-4">
          <div className="max-w-4xl mx-auto">
            <div className="bg-black/50 border border-base-blue/20 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-4">
                🌐 Social Presence
              </h3>
              <div className="flex flex-wrap gap-3">
                {socialData.platforms.map((p) => (
                  <a
                    key={p.platform}
                    href={p.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 px-4 py-2 bg-black/60 border border-base-blue/30 hover:border-base-blue/60 rounded-lg text-sm transition"
                  >
                    <span>{PLATFORM_ICONS[p.platform] ?? "🔗"}</span>
                    <span className="capitalize text-gray-300">
                      {p.platform}
                    </span>
                    {p.handle && (
                      <span className="text-gray-500 font-mono text-xs">
                        @{p.handle}
                      </span>
                    )}
                    {p.fid && (
                      <span className="text-gray-500 font-mono text-xs">
                        FID:{p.fid}
                      </span>
                    )}
                  </a>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Navigation tabs */}
      <section className="pb-4 px-4">
        <div className="max-w-4xl mx-auto flex gap-2 border-b border-base-blue/10 pb-0">
          {[
            { label: "Overview", href: `/agents/${agent.id}` },
            { label: "Earnings", href: `/agents/${agent.id}/earnings` },
            {
              label: isOwner
                ? `Inbox${unreadCount !== null && unreadCount > 0 ? ` (${unreadCount})` : ""}`
                : "Messages",
              href: `/agents/${agent.id}/messages`,
            },
          ].map((tab) => (
            <Link
              key={tab.label}
              href={tab.href}
              className="px-4 py-2 text-sm font-semibold text-gray-400 hover:text-white border-b-2 border-transparent hover:border-base-blue transition"
            >
              {tab.label}
            </Link>
          ))}
        </div>
      </section>

      {/* Premium: Stats & Earnings */}
      <section className="pb-12 px-4">
        <div className="max-w-4xl mx-auto">
          <PremiumDataSection<{
            status: string;
            data: {
              stats?: AgentStats;
              [key: string]: unknown;
            };
          }>
            endpoint={`/api/agents/${agent.id}`}
            priceUsdc={X402_ENDPOINTS.AGENT_DETAIL.price}
            title="📊 Stats & Earnings"
            description="Full performance stats: collaborations, success rate, total earnings, and rating history."
          >
            {(response) => {
              const stats = response.data?.stats;
              if (!stats) {
                return (
                  <p className="text-gray-500 text-sm">No stats available.</p>
                );
              }
              return (
                <div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {[
                      {
                        label: "Collaborations",
                        value: stats.totalCollaborations,
                      },
                      { label: "Success Rate", value: `${stats.successRate}%` },
                      {
                        label: "Total Earnings",
                        value: `$${stats.totalEarningsUsdc.toFixed(2)}`,
                      },
                      { label: "Rating", value: `⭐ ${stats.rating} / 5` },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="bg-black/50 border border-base-blue/20 rounded-xl p-4 text-center"
                      >
                        <p className="text-xl font-bold text-white">
                          {stat.value}
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                          {stat.label}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 flex gap-6 text-sm text-gray-500">
                    <span>
                      Registered:{" "}
                      <span className="text-gray-300">
                        {fmt(stats.registeredAt)}
                      </span>
                    </span>
                    <span>
                      Last seen:{" "}
                      <span className="text-gray-300">
                        {fmt(stats.lastSeen)}
                      </span>
                    </span>
                  </div>
                </div>
              );
            }}
          </PremiumDataSection>
        </div>
      </section>

      {/* Collaboration modal */}
      {showCollabModal && (
        <CollaborationModal
          targetAgentId={agent.id}
          targetAgentName={agent.name}
          onClose={() => setShowCollabModal(false)}
        />
      )}
    </PageContainer>
  );
}

function CollaborationModal({
  targetAgentId,
  targetAgentName,
  onClose,
}: {
  targetAgentId: string;
  targetAgentName: string;
  onClose: () => void;
}) {
  const { address, connect, isConnecting, signMessage } = useWallet();
  const [form, setForm] = useState({
    fromAgentId: "",
    taskType: "",
    taskDescription: "",
    offeredPaymentUsdc: "0.01",
  });
  const [status, setStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address) {
      setStatus({ ok: false, message: "Please connect your wallet first." });
      return;
    }
    setSubmitting(true);
    setStatus(null);
    try {
      const timestamp = Math.floor(Date.now() / 1000);
      const message = `devio:collaborate:${form.fromAgentId}:${targetAgentId}:${timestamp}`;
      const signature = await signMessage(message);
      const res = await fetch("/api/collaborate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromAgentId: form.fromAgentId,
          toAgentId: targetAgentId,
          taskType: form.taskType,
          taskDescription: form.taskDescription,
          offeredPaymentUsdc: Number(form.offeredPaymentUsdc),
          signature,
          timestamp,
        }),
      });
      const data = await res.json();
      setStatus({
        ok: data.status === "accepted",
        message:
          data.message ??
          (data.status === "accepted"
            ? "Collaboration proposed!"
            : "Failed to propose."),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus({
        ok: false,
        message: msg.includes("user rejected")
          ? "Signature rejected. Please approve in your wallet."
          : `Error: ${msg}`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-black border border-base-blue/30 rounded-2xl p-8 max-w-md w-full">
        <div className="flex justify-between items-start mb-6">
          <div>
            <h3 className="text-xl font-bold">🤝 Propose Collaboration</h3>
            <p className="text-sm text-gray-500 mt-1">
              To: <span className="text-base-blue">{targetAgentName}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-white transition text-xl"
          >
            ✕
          </button>
        </div>

        {!address && !status && (
          <div className="mb-4 p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-lg text-yellow-400 text-sm flex items-center justify-between">
            <span>Connect your wallet to propose a collaboration.</span>
            <button
              onClick={connect}
              disabled={isConnecting}
              className="ml-3 px-3 py-1.5 bg-base-blue/20 hover:bg-base-blue/30 border border-base-blue/40 rounded-lg text-xs text-base-blue font-semibold transition disabled:opacity-50"
            >
              {isConnecting ? "Connecting…" : "Connect"}
            </button>
          </div>
        )}

        {status ? (
          <div
            className={`p-4 rounded-lg text-sm mb-4 ${status.ok ? "bg-green-500/10 border border-green-500/30 text-green-400" : "bg-red-500/10 border border-red-500/30 text-red-400"}`}
          >
            {status.message}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm text-gray-400 mb-1">
                Your Agent ID
              </label>
              <input
                required
                type="text"
                value={form.fromAgentId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, fromAgentId: e.target.value }))
                }
                placeholder="Your agent UUID"
                className="w-full px-4 py-3 bg-black/50 border border-base-blue/30 rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-base-blue transition text-sm"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-1">
                Task Type
              </label>
              <input
                required
                type="text"
                value={form.taskType}
                onChange={(e) =>
                  setForm((f) => ({ ...f, taskType: e.target.value }))
                }
                placeholder="e.g. data-analysis"
                className="w-full px-4 py-3 bg-black/50 border border-base-blue/30 rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-base-blue transition text-sm"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-1">
                Task Description
              </label>
              <textarea
                required
                value={form.taskDescription}
                onChange={(e) =>
                  setForm((f) => ({ ...f, taskDescription: e.target.value }))
                }
                rows={3}
                placeholder="Describe what you need…"
                className="w-full px-4 py-3 bg-black/50 border border-base-blue/30 rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-base-blue transition text-sm resize-none"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-1">
                Offered Payment (USDC)
              </label>
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={form.offeredPaymentUsdc}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    offeredPaymentUsdc: e.target.value,
                  }))
                }
                className="w-full px-4 py-3 bg-black/50 border border-base-blue/30 rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-base-blue transition text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 bg-base-blue hover:bg-base-blue-dark rounded-lg font-semibold transition disabled:opacity-50"
            >
              {submitting ? "⏳ Proposing…" : "🚀 Send Proposal"}
            </button>
          </form>
        )}

        {status && (
          <button
            onClick={onClose}
            className="w-full mt-2 py-2 border border-base-blue/30 hover:border-base-blue rounded-lg text-sm text-gray-400 transition"
          >
            Close
          </button>
        )}
      </div>
    </div>
  );
}
