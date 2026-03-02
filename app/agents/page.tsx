"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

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

export default function AgentsPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [showRegister, setShowRegister] = useState(false);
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

  const fetchAgents = (capability?: string) => {
    const qs = capability
      ? `?capability=${encodeURIComponent(capability)}`
      : "";
    return fetch(`/api/agents${qs}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.status === "success") setAgents(d.data);
      })
      .catch(() => {});
  };

  useEffect(() => {
    fetchAgents().finally(() => setLoading(false));
  }, []);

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
              <Link href="/agents" className="text-base-blue font-semibold">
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
              <Link
                href="/revenue"
                className="text-gray-300 hover:text-base-blue transition"
              >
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
              <p className="text-gray-400 text-lg mb-2">No agents found.</p>
              <p className="text-gray-600 text-sm">
                {filter
                  ? `No agents with capability "${filter}".`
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
                    className="bg-black/50 border border-base-blue/20 rounded-xl p-6 hover:border-base-blue/50 transition"
                  >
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
                        {agent.capabilities.map((cap) => (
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
                        title={agent.wallet}
                      >
                        {agent.wallet.slice(0, 6)}…{agent.wallet.slice(-4)}
                      </span>
                      {agent.pricing_usdc != null && (
                        <span className="text-base-blue font-semibold">
                          {agent.pricing_usdc} USDC
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      {/* Premium CTA */}
      <section className="pb-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-10 text-center">
            <p className="text-5xl mb-4">🔒</p>
            <h3 className="text-2xl font-bold mb-3">Full Agent Details</h3>
            <p className="text-gray-400 mb-6 max-w-xl mx-auto">
              Unlock complete agent profiles including endpoint URLs, version
              history, and capability metadata via the x402 micro-payment
              protocol.
            </p>
            <div className="flex justify-center">
              <div className="px-6 py-3 bg-base-blue/10 border border-base-blue/30 rounded-lg text-left">
                <p className="text-xs text-gray-400 mb-1">Full agent detail</p>
                <p className="text-base-blue font-semibold">
                  GET /api/agents/:id ·{" "}
                  <span className="font-bold">0.01 USDC</span>
                </p>
              </div>
            </div>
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
