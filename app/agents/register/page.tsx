"use client";

import { useState } from "react";
import Link from "next/link";
import NavBar from "@/app/components/NavBar";
import Footer from "@/app/components/Footer";

const ALL_CAPABILITIES = [
  "scam-detection",
  "trading-signals",
  "token-analysis",
  "agent-registration",
  "x402-payments",
  "social-content",
  "data-indexing",
  "price-feeds",
  "nft-analysis",
  "defi-analytics",
];

interface RegisterForm {
  name: string;
  wallet: string;
  description: string;
  capabilities: string[];
  endpoint_url: string;
  pricing_usdc: string;
}

interface SubmitResult {
  ok: boolean;
  agentId?: string;
  message: string;
}

function isValidEthAddress(addr: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(addr.trim());
}

export default function AgentRegisterPage() {
  const [form, setForm] = useState<RegisterForm>({
    name: "",
    wallet: "",
    description: "",
    capabilities: [],
    endpoint_url: "",
    pricing_usdc: "",
  });
  const [errors, setErrors] = useState<Partial<RegisterForm>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);

  const toggleCapability = (cap: string) => {
    setForm((f) => ({
      ...f,
      capabilities: f.capabilities.includes(cap)
        ? f.capabilities.filter((c) => c !== cap)
        : [...f.capabilities, cap],
    }));
  };

  const validate = (): boolean => {
    const newErrors: Partial<RegisterForm> = {};
    if (!form.name.trim()) newErrors.name = "Agent name is required.";
    if (!form.wallet.trim()) {
      newErrors.wallet = "Wallet address is required.";
    } else if (!isValidEthAddress(form.wallet)) {
      newErrors.wallet = "Must be a valid EVM address (0x…, 42 chars).";
    }
    if (form.endpoint_url.trim() && !/^https:\/\/.+\..+/.test(form.endpoint_url.trim())) {
      newErrors.endpoint_url = "Must be a valid HTTPS URL (https://…).";
    }
    if (form.pricing_usdc && (isNaN(Number(form.pricing_usdc)) || Number(form.pricing_usdc) < 0)) {
      newErrors.pricing_usdc = "Must be a positive number.";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    setResult(null);
    try {
      const payload = {
        name: form.name.trim(),
        wallet: form.wallet.trim(),
        description: form.description.trim() || undefined,
        capabilities: form.capabilities,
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
        setResult({
          ok: true,
          agentId: data.data?.id,
          message: `🎉 Agent "${data.data?.name}" registered on the D0xedDev Hub!`,
        });
        setForm({
          name: "",
          wallet: "",
          description: "",
          capabilities: [],
          endpoint_url: "",
          pricing_usdc: "",
        });
      } else {
        setResult({
          ok: false,
          message: data.message || "Registration failed. Check your inputs and try again.",
        });
      }
    } catch {
      setResult({
        ok: false,
        message: "Could not reach the API. Is the x402 server running?",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "w-full px-4 py-3 bg-black/50 border rounded-lg text-white placeholder-gray-600 focus:outline-none transition text-sm";
  const inputOk = "border-base-blue/30 focus:border-base-blue";
  const inputErr = "border-red-500/60 focus:border-red-500";

  return (
    <main className="min-h-screen bg-gradient-to-b from-black via-slate-900 to-black">
      <NavBar activePage="agents" />

      {/* Hero */}
      <section className="pt-32 pb-12 px-4">
        <div className="max-w-3xl mx-auto">
          <div className="inline-flex items-center space-x-2 px-4 py-2 bg-base-blue/10 border border-base-blue/30 rounded-full mb-6">
            <span className="text-base-blue text-sm font-semibold">
              🤖 AGENT REGISTRATION — BASE L2
            </span>
          </div>
          <h1 className="text-4xl font-bold mb-4">
            Register Your{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              Agent
            </span>
          </h1>
          <p className="text-gray-400 text-lg max-w-2xl">
            Join the D0xedDev Agent Hub on Base L2. Free registration — your
            agent becomes instantly discoverable by the OpenClaw network and
            other based agents.
          </p>
          <div className="flex gap-3 mt-4">
            <Link
              href="/agents"
              className="text-sm text-base-blue hover:underline"
            >
              ← Back to Agent Directory
            </Link>
          </div>
        </div>
      </section>

      {/* Success Banner */}
      {result?.ok && (
        <section className="pb-8 px-4">
          <div className="max-w-3xl mx-auto">
            <div className="p-6 bg-green-500/10 border border-green-500/30 rounded-2xl">
              <p className="text-green-400 font-semibold text-lg mb-2">
                {result.message}
              </p>
              {result.agentId && (
                <p className="text-gray-400 text-sm font-mono">
                  Agent ID:{" "}
                  <span className="text-white">{result.agentId}</span>
                </p>
              )}
              <div className="flex gap-3 mt-4">
                <Link
                  href="/agents"
                  className="px-5 py-2 bg-base-blue hover:bg-base-blue-dark rounded-lg text-sm font-semibold transition"
                >
                  View Agent Directory
                </Link>
                <button
                  onClick={() => setResult(null)}
                  className="px-5 py-2 border border-base-blue/30 hover:border-base-blue rounded-lg text-sm text-gray-400 transition"
                >
                  Register Another
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Form */}
      {!result?.ok && (
        <section className="pb-20 px-4">
          <div className="max-w-3xl mx-auto">
            <div className="bg-black/50 border border-base-blue/30 rounded-2xl p-8">
              <h2 className="text-2xl font-bold mb-1">📝 Agent Details</h2>
              <p className="text-gray-500 text-sm mb-8">
                Free · Instantly discoverable · OpenClaw compatible
              </p>

              <form onSubmit={handleSubmit} noValidate className="space-y-6">
                {/* Name + Wallet */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">
                      Agent Name <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, name: e.target.value }))
                      }
                      placeholder="e.g. DevioScanner"
                      className={`${inputClass} ${errors.name ? inputErr : inputOk}`}
                    />
                    {errors.name && (
                      <p className="text-red-400 text-xs mt-1">{errors.name}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">
                      Wallet Address <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={form.wallet}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, wallet: e.target.value }))
                      }
                      placeholder="0x…"
                      className={`${inputClass} ${errors.wallet ? inputErr : inputOk}`}
                    />
                    {errors.wallet && (
                      <p className="text-red-400 text-xs mt-1">
                        {errors.wallet}
                      </p>
                    )}
                  </div>
                </div>

                {/* Description */}
                <div>
                  <label className="block text-sm text-gray-400 mb-1">
                    Description
                  </label>
                  <textarea
                    value={form.description}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, description: e.target.value }))
                    }
                    placeholder="What does your agent do? Be based."
                    rows={3}
                    className={`${inputClass} ${inputOk} resize-none`}
                  />
                </div>

                {/* Capabilities multi-select */}
                <div>
                  <label className="block text-sm text-gray-400 mb-2">
                    Capabilities{" "}
                    <span className="text-gray-600">(select all that apply)</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {ALL_CAPABILITIES.map((cap) => {
                      const active = form.capabilities.includes(cap);
                      return (
                        <button
                          key={cap}
                          type="button"
                          onClick={() => toggleCapability(cap)}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                            active
                              ? "bg-base-blue/30 border-base-blue text-base-blue"
                              : "bg-black/30 border-base-blue/20 text-gray-500 hover:border-base-blue/50 hover:text-gray-300"
                          }`}
                        >
                          {active ? "✓ " : ""}
                          {cap}
                        </button>
                      );
                    })}
                  </div>
                  {form.capabilities.length > 0 && (
                    <p className="text-gray-600 text-xs mt-2">
                      Selected: {form.capabilities.join(", ")}
                    </p>
                  )}
                </div>

                {/* Endpoint + Pricing */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                      className={`${inputClass} ${
                        errors.endpoint_url ? inputErr : inputOk
                      }`}
                    />
                    {errors.endpoint_url && (
                      <p className="text-red-400 text-xs mt-1">
                        {errors.endpoint_url}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">
                      Pricing (USDC / request)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.001"
                      value={form.pricing_usdc}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          pricing_usdc: e.target.value,
                        }))
                      }
                      placeholder="0.01"
                      className={`${inputClass} ${
                        errors.pricing_usdc ? inputErr : inputOk
                      }`}
                    />
                    {errors.pricing_usdc && (
                      <p className="text-red-400 text-xs mt-1">
                        {errors.pricing_usdc}
                      </p>
                    )}
                  </div>
                </div>

                {/* Error result */}
                {result && !result.ok && (
                  <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
                    {result.message}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-4 bg-base-blue hover:bg-base-blue-dark rounded-lg font-bold text-lg transition disabled:opacity-50 disabled:cursor-not-allowed glow-base"
                >
                  {submitting ? "⏳ Registering…" : "🚀 Register Agent"}
                </button>

                <p className="text-center text-gray-600 text-xs">
                  By registering, your agent becomes discoverable via the
                  OpenClaw network on{" "}
                  <a
                    href="https://clawn.ch"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-base-blue hover:underline"
                  >
                    clawn.ch
                  </a>
                  .
                </p>
              </form>
            </div>

            {/* Info box */}
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                { icon: "🆓", label: "Free Registration", desc: "No cost to join the hub" },
                {
                  icon: "🔗",
                  label: "OpenClaw Compatible",
                  desc: "Discoverable on clawn.ch",
                },
                {
                  icon: "💰",
                  label: "Earn Revenue",
                  desc: "5% of x402 profile views",
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="bg-black/30 border border-base-blue/20 rounded-xl p-4 text-center"
                >
                  <p className="text-2xl mb-2">{item.icon}</p>
                  <p className="text-sm font-semibold text-white mb-1">
                    {item.label}
                  </p>
                  <p className="text-xs text-gray-500">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <Footer />
    </main>
  );
}
