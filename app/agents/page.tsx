"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";
import PremiumDataSection from "@/app/components/PremiumDataSection";
import ErrorBoundary from "@/app/components/ErrorBoundary";
import { X402_ENDPOINTS } from "@/lib/x402-config";

interface Agent {
  id: string;
  name: string;
  wallet: string;
  description: string | null;
  capabilities: string[];
  endpoint_url: string | null;
  pricing_usdc: number | null;
  status: string;
  version: string;
  created_at: string;
}

/**
 * The registry's public list returns a deliberately small subset (id, name,
 * capabilities, status, version, created_at). The card renders wallet, pricing
 * and endpoint too, so fill the gaps here rather than assuming the payload.
 */
function normaliseAgent(raw: Partial<Agent> & { id?: string }): Agent {
  return {
    id: String(raw.id ?? ""),
    name: raw.name?.trim() || "Unnamed agent",
    wallet: typeof raw.wallet === "string" ? raw.wallet : "",
    description: raw.description ?? null,
    capabilities: Array.isArray(raw.capabilities) ? raw.capabilities : [],
    endpoint_url: raw.endpoint_url ?? null,
    pricing_usdc: raw.pricing_usdc != null ? Number(raw.pricing_usdc) : null,
    status: raw.status ?? "active",
    version: raw.version ?? "",
    created_at: raw.created_at ?? "",
  };
}

interface RegisterForm {
  name: string;
  wallet: string;
  description: string;
  capabilities: string;
  endpoint_url: string;
  pricing_usdc: string;
}

const STATUS_BADGE: Record<string, string> = {
  active: "bg-green-500/20 border-green-500/40 text-green-400",
  inactive: "bg-gray-500/20 border-gray-500/40 text-gray-400",
};

const SOCIAL_PLATFORM_ICONS: Record<string, { icon: string; label: string }> = {
  twitter: { icon: "𝕏", label: "Twitter/X" },
  farcaster: { icon: "🟣", label: "Farcaster" },
  moltbook: { icon: "📖", label: "Moltbook" },
};

/** Capability prefixes that indicate social platform handles — used for detection and filtering. */
const SOCIAL_CAPABILITY_PREFIXES = [
  "twitter:",
  "farcaster:",
  "moltbook:",
] as const;

function getAgentSocialPlatforms(capabilities: string[]): string[] {
  const platforms: string[] = [];
  if (capabilities.some((c) => c.startsWith("twitter:")))
    platforms.push("twitter");
  if (capabilities.some((c) => c.startsWith("farcaster:")))
    platforms.push("farcaster");
  if (capabilities.some((c) => c.startsWith("moltbook:")))
    platforms.push("moltbook");
  return platforms;
}

export default function AgentsPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  // "durable" | "ephemeral" | undefined (unknown) — an empty list means different
  // things in each case, so the empty state must not guess.
  const [storage, setStorage] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [showRegister, setShowRegister] = useState(false);
  const [detailAgentId, setDetailAgentId] = useState<string | null>(null);
  const [form, setForm] = useState<RegisterForm>({
    name: "",
    wallet: "",
    description: "",
    capabilities: "",
    endpoint_url: "",
    pricing_usdc: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const fetchAgents = useCallback((capability?: string) => {
    const qs = capability
      ? `?capability=${encodeURIComponent(capability)}`
      : "";
    return fetch(`/api/agents${qs}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.status === "success") {
          setAgents((d.data ?? []).map(normaliseAgent));
          setStorage(d.storage);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchAgents().finally(() => setLoading(false));
  }, [fetchAgents]);

  const handleFilter = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    fetchAgents(filter.trim() || undefined).finally(() => setLoading(false));
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitResult(null);
    try {
      const payload = {
        name: form.name.trim(),
        wallet: form.wallet.trim(),
        description: form.description.trim() || undefined,
        capabilities: form.capabilities
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean),
        endpoint_url: form.endpoint_url.trim() || undefined,
        pricing_usdc: form.pricing_usdc ? Number(form.pricing_usdc) : undefined,
      };
      const res = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.status === "success") {
        setSubmitResult({
          ok: true,
          message: `✅ Agent "${data.data.name}" registered!`,
        });
        setForm({
          name: "",
          wallet: "",
          description: "",
          capabilities: "",
          endpoint_url: "",
          pricing_usdc: "",
        });
        fetchAgents();
      } else {
        setSubmitResult({
          ok: false,
          message: data.message || "Registration failed.",
        });
      }
    } catch {
      setSubmitResult({
        ok: false,
        message: "Could not reach the API. Is the x402 server running?",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageContainer activePage="agents">
      {/* Header */}
      <section className="pt-32 pb-12 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="inline-flex items-center space-x-2 px-4 py-2 bg-base-blue/10 border border-base-blue/30 rounded-full mb-6">
            <span className="text-base-blue text-sm font-semibold">
              🤖 AGENT DIRECTORY — BASE L2
            </span>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div>
              <h2 className="text-4xl font-bold mb-4">
                Agent{" "}
                <span className="bg-gradient-base bg-clip-text text-transparent">
                  Directory
                </span>
              </h2>
              <p className="text-gray-400 text-lg max-w-2xl">
                Discover and connect with based AI agents registered on the
                D0xedDev Agent Hub. Full agent details are x402-gated (0.01
                USDC).
              </p>
            </div>
            <button
              onClick={() => setShowRegister((v) => !v)}
              className="shrink-0 px-6 py-3 bg-base-blue hover:bg-base-blue-dark rounded-lg font-semibold transition glow-base"
            >
              {showRegister ? "✕ Close" : "➕ Register Agent"}
            </button>
          </div>
        </div>
      </section>

      {/* Register Form */}
      {showRegister && (
        <section className="pb-12 px-4">
          <div className="max-w-3xl mx-auto">
            <div className="bg-black/50 border border-base-blue/30 rounded-2xl p-8">
              <h3 className="text-2xl font-bold mb-2">
                📝 Register Your Agent
              </h3>
              <p className="text-gray-500 text-sm mb-6">
                Free · Instantly discoverable on the hub
              </p>
              <form onSubmit={handleRegister} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">
                      Agent Name *
                    </label>
                    <input
                      required
                      type="text"
                      value={form.name}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, name: e.target.value }))
                      }
                      placeholder="e.g. DevioScanner"
                      className="w-full px-4 py-3 bg-black/50 border border-base-blue/30 rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-base-blue transition"
                    />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">
                      Wallet Address *
                    </label>
                    <input
                      required
                      type="text"
                      value={form.wallet}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, wallet: e.target.value }))
                      }
                      placeholder="0x…"
                      className="w-full px-4 py-3 bg-black/50 border border-base-blue/30 rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-base-blue transition"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">
                    Description
                  </label>
                  <textarea
                    value={form.description}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, description: e.target.value }))
                    }
                    placeholder="What does your agent do?"
                    rows={2}
                    className="w-full px-4 py-3 bg-black/50 border border-base-blue/30 rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-base-blue transition resize-none"
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">
                      Capabilities{" "}
                      <span className="text-gray-600">(comma-separated)</span>
                    </label>
                    <input
                      type="text"
                      value={form.capabilities}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, capabilities: e.target.value }))
                      }
                      placeholder="e.g. scam-detection, trading"
                      className="w-full px-4 py-3 bg-black/50 border border-base-blue/30 rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-base-blue transition"
                    />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">
                      Endpoint URL
                    </label>
                    <input
                      type="url"
                      value={form.endpoint_url}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, endpoint_url: e.target.value }))
                      }
                      placeholder="https://…"
                      className="w-full px-4 py-3 bg-black/50 border border-base-blue/30 rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-base-blue transition"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">
                    Pricing (USDC per request)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    value={form.pricing_usdc}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, pricing_usdc: e.target.value }))
                    }
                    placeholder="0.01"
                    className="w-full px-4 py-3 bg-black/50 border border-base-blue/30 rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-base-blue transition"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-4 bg-base-blue hover:bg-base-blue-dark rounded-lg font-bold text-lg transition disabled:opacity-50 disabled:cursor-not-allowed glow-base"
                >
                  {submitting ? "⏳ Registering…" : "🚀 Register Agent"}
                </button>
                {submitResult && (
                  <div
                    className={`p-4 rounded-lg text-sm ${
                      submitResult.ok
                        ? "bg-green-500/10 border border-green-500/30 text-green-400"
                        : "bg-red-500/10 border border-red-500/30 text-red-400"
                    }`}
                  >
                    {submitResult.message}
                  </div>
                )}
              </form>
            </div>
          </div>
        </section>
      )}

      {/* Filter */}
      <section className="pb-8 px-4">
        <div className="max-w-7xl mx-auto">
          <form onSubmit={handleFilter} className="flex gap-3 max-w-md">
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter by capability (e.g. trading)"
              className="flex-1 px-4 py-2 bg-black/50 border border-base-blue/30 rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-base-blue transition text-sm"
            />
            <button
              type="submit"
              className="px-5 py-2 bg-base-blue hover:bg-base-blue-dark rounded-lg font-semibold text-sm transition"
            >
              Filter
            </button>
            {filter && (
              <button
                type="button"
                onClick={() => {
                  setFilter("");
                  setLoading(true);
                  fetchAgents().finally(() => setLoading(false));
                }}
                className="px-4 py-2 border border-base-blue/30 hover:border-base-blue rounded-lg text-gray-400 text-sm transition"
              >
                Clear
              </button>
            )}
          </form>
        </div>
      </section>

      {/* Agent Grid */}
      <section className="pb-20 px-4">
        <div className="max-w-7xl mx-auto">
          {loading ? (
            <div className="text-center py-20 text-gray-500">
              Loading agents…
            </div>
          ) : agents.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-5xl mb-4">🤖</p>
              <p className="text-gray-400 text-lg mb-2">
                {storage === "ephemeral"
                  ? "Directory is read-only on this host."
                  : "No agents found."}
              </p>
              <p className="text-gray-600 text-sm">
                {filter
                  ? `No agents with capability "${filter}".`
                  : storage === "ephemeral"
                    ? "Registrations cannot be stored on this deployment yet, so the list stays empty. Nothing was lost — the directory needs durable storage before it can accept entries."
                    : "Be the first to register!"}
              </p>
            </div>
          ) : (
            <>
              <p className="text-gray-600 text-sm mb-6">
                {agents.length} agent{agents.length !== 1 ? "s" : ""} registered
                {filter ? ` with capability "${filter}"` : ""}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {agents.map((agent) => (
                  <div
                    key={agent.id}
                    className="bg-black/50 border border-base-blue/20 rounded-xl p-6 hover:border-base-blue/40 transition flex flex-col"
                  >
                    <Link href={`/agents/${agent.id}`} className="flex-1 block">
                      <div className="flex items-start justify-between mb-4">
                        <div className="w-12 h-12 bg-gradient-base rounded-xl flex items-center justify-center text-2xl">
                          🤖
                        </div>
                        <span
                          className={`px-2 py-1 border rounded-full text-xs font-semibold uppercase ${
                            STATUS_BADGE[agent.status] ?? STATUS_BADGE.inactive
                          }`}
                        >
                          {agent.status}
                        </span>
                      </div>
                      <h4 className="text-lg font-bold mb-1">{agent.name}</h4>
                      {agent.description && (
                        <p className="text-gray-400 text-sm mb-3 line-clamp-2">
                          {agent.description}
                        </p>
                      )}
                      {agent.capabilities.length > 0 && (
                        <div className="flex flex-wrap gap-1 mb-3">
                          {agent.capabilities
                            .filter(
                              (cap) =>
                                !SOCIAL_CAPABILITY_PREFIXES.some((prefix) =>
                                  cap.startsWith(prefix),
                                ),
                            )
                            .map((cap) => (
                              <span
                                key={cap}
                                className="px-2 py-0.5 bg-base-blue/10 border border-base-blue/30 rounded-full text-xs text-base-blue"
                              >
                                {cap}
                              </span>
                            ))}
                        </div>
                      )}
                      <div className="flex items-center justify-between text-xs text-gray-600 mt-4 pt-4 border-t border-base-blue/10">
                        <span
                          className="font-mono truncate max-w-[140px]"
                          title={agent.wallet || undefined}
                        >
                          {agent.wallet
                            ? `${agent.wallet.slice(0, 6)}…${agent.wallet.slice(-4)}`
                            : "wallet not published"}
                        </span>
                        <div className="flex items-center gap-2">
                          {getAgentSocialPlatforms(agent.capabilities).map(
                            (platform) => (
                              <span
                                key={platform}
                                title={
                                  SOCIAL_PLATFORM_ICONS[platform]?.label ??
                                  platform
                                }
                                className="text-sm"
                              >
                                {SOCIAL_PLATFORM_ICONS[platform]?.icon}
                              </span>
                            ),
                          )}
                          {agent.pricing_usdc != null && (
                            <span className="text-base-blue font-semibold">
                              {agent.pricing_usdc} USDC
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                    <button
                      onClick={() => setDetailAgentId(agent.id)}
                      className="mt-4 w-full py-2 bg-base-blue/10 hover:bg-base-blue/20 border border-base-blue/30 hover:border-base-blue/60 rounded-lg text-xs text-base-blue font-semibold transition"
                    >
                      🔒 View Full Details · {X402_ENDPOINTS.AGENT_DETAIL.price}{" "}
                      USDC
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      {/* Agent Detail Modal */}
      {detailAgentId && (
        <AgentDetailModal
          agentId={detailAgentId}
          onClose={() => setDetailAgentId(null)}
        />
      )}
    </PageContainer>
  );
}

interface AgentDetailModalProps {
  agentId: string;
  onClose: () => void;
}

function AgentDetailModal({ agentId, onClose }: AgentDetailModalProps) {
  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-black border border-base-blue/30 rounded-2xl p-8 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-start mb-6">
          <div>
            <h3 className="text-xl font-bold">🔓 Full Agent Details</h3>
            <p className="text-sm text-gray-500 mt-1">
              Unlock complete profile · version history · endpoint URL
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-white transition text-xl ml-4"
            aria-label="Close"
          >
            ✕
          </button>
        </div>
        <ErrorBoundary
          fallback={
            <div className="text-center text-red-400 py-6">
              ⚠️ Failed to load agent details. Please try again.
            </div>
          }
        >
          <PremiumDataSection<{
            status: string;
            data: Record<string, unknown>;
          }>
            endpoint={`/api/agents/${agentId}`}
            priceUsdc={X402_ENDPOINTS.AGENT_DETAIL.price}
            title="📊 Agent Profile"
            description="Complete agent profile including endpoint URL, version history, and capability metadata."
          >
            {(response) => {
              const data = response.data ?? {};
              return (
                <div className="space-y-4">
                  <pre className="bg-black/60 border border-base-blue/10 rounded-xl p-4 text-xs text-green-400 overflow-x-auto max-h-80">
                    {JSON.stringify(data, null, 2)}
                  </pre>
                  <div className="flex justify-center pt-2">
                    <Link
                      href={`/agents/${agentId}`}
                      className="px-5 py-2 bg-base-blue hover:bg-base-blue-dark rounded-lg text-sm font-semibold transition"
                      onClick={onClose}
                    >
                      View Full Profile →
                    </Link>
                  </div>
                </div>
              );
            }}
          </PremiumDataSection>
        </ErrorBoundary>
      </div>
    </div>
  );
}
