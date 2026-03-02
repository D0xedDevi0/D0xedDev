"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import WalletConnect from "@/app/components/WalletConnect";
import PaymentModal from "@/app/components/PaymentModal";
import { useWallet } from "@/app/components/WalletProvider";
import {
  decodePaymentRequired,
  getProofFromCache,
  cacheProof,
} from "@/app/lib/x402-client";
import type { X402PaymentRequired, SectionStatus } from "@/lib/x402-types";

interface TaskCounts {
  pending: number;
  assigned: number;
  in_progress: number;
  completed: number;
  failed: number;
  total: number;
}

interface TaskFormData {
  title: string;
  description: string;
  capability_required: string;
  requester_wallet: string;
}

const CAPABILITY_OPTIONS = [
  "scam-detection",
  "trading",
  "analysis",
  "summarize",
  "search",
];

const STATUS_META = [
  {
    key: "pending",
    label: "Pending",
    emoji: "⏳",
    border: "border-yellow-500/30",
    text: "text-yellow-400",
  },
  {
    key: "assigned",
    label: "Assigned",
    emoji: "📋",
    border: "border-blue-500/30",
    text: "text-blue-400",
  },
  {
    key: "in_progress",
    label: "In Progress",
    emoji: "⚙️",
    border: "border-purple-500/30",
    text: "text-purple-400",
  },
  {
    key: "completed",
    label: "Completed",
    emoji: "✅",
    border: "border-green-500/30",
    text: "text-green-400",
  },
  {
    key: "failed",
    label: "Failed",
    emoji: "❌",
    border: "border-red-500/30",
    text: "text-red-400",
  },
];

export default function TasksPage() {
  const [counts, setCounts] = useState<TaskCounts | null>(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<TaskFormData>({
    title: "",
    description: "",
    capability_required: "scam-detection",
    requester_wallet: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Premium section state
  const { address } = useWallet();
  const [tasksData, setTasksData] = useState<object | null>(null);
  const [tasksStatus, setTasksStatus] = useState<SectionStatus>("idle");
  const [activePayment, setActivePayment] =
    useState<X402PaymentRequired | null>(null);

  const fetchCounts = () =>
    fetch("/api/tasks/count")
      .then((r) => r.json())
      .then((d) => {
        if (d.status === "success") setCounts(d.data);
      })
      .catch(() => {});

  useEffect(() => {
    fetchCounts().finally(() => setLoading(false));
  }, []);

  const fetchTaskList = useCallback(
    async (extraHeaders?: Record<string, string>) => {
      if (!address) return;
      setTasksStatus("loading");

      const headers: Record<string, string> = {};
      const cachedProof = getProofFromCache("/api/tasks", address);
      if (cachedProof) Object.assign(headers, cachedProof);
      if (extraHeaders) Object.assign(headers, extraHeaders);

      try {
        const res = await fetch("/api/tasks", { headers });
        if (res.status === 402) {
          const headerVal = res.headers.get("payment-required");
          if (headerVal) setActivePayment(decodePaymentRequired(headerVal));
          setTasksStatus("idle");
          return;
        }
        if (!res.ok) {
          setTasksStatus("error");
          return;
        }
        const data = await res.json();
        setTasksData(data);
        setTasksStatus("loaded");
      } catch {
        setTasksStatus("error");
      }
    },
    [address],
  );

  const handleTaskPaymentSuccess = useCallback(
    async (paymentHeaders: Record<string, string>) => {
      if (address) cacheProof("/api/tasks", address, paymentHeaders);
      setActivePayment(null);
      await fetchTaskList(paymentHeaders);
    },
    [address, fetchTaskList],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitResult(null);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.status === "success") {
        setSubmitResult({ ok: true, message: data.message });
        setForm({
          title: "",
          description: "",
          capability_required: "scam-detection",
          requester_wallet: "",
        });
        fetchCounts();
      } else {
        setSubmitResult({
          ok: false,
          message: data.message || "Failed to submit task.",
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
              <Link
                href="/agents"
                className="text-gray-300 hover:text-base-blue transition"
              >
                Agents
              </Link>
              <Link
                href="/trading"
                className="text-gray-300 hover:text-base-blue transition"
              >
                Trading
              </Link>
              <Link href="/tasks" className="text-base-blue font-semibold">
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
              <WalletConnect />
            </div>
          </div>
        </div>
      </nav>

      {/* Header */}
      <section className="pt-32 pb-12 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="inline-flex items-center space-x-2 px-4 py-2 bg-base-blue/10 border border-base-blue/30 rounded-full mb-6">
            <span className="text-base-blue text-sm font-semibold">
              🤝 MULTI-AGENT COLLABORATION
            </span>
          </div>
          <h2 className="text-4xl font-bold mb-4">
            Task{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              Board
            </span>
          </h2>
          <p className="text-gray-400 text-lg max-w-2xl">
            Submit tasks to the collaboration layer. The router auto-assigns to
            the best available agent based on capability using load-balanced
            routing.
          </p>
        </div>
      </section>

      {/* Task Status Counts */}
      <section className="pb-12 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-4">
            {STATUS_META.map(({ key, label, emoji, border, text }) => (
              <div
                key={key}
                className={`bg-black/50 border ${border} rounded-xl p-5 text-center hover:opacity-90 transition`}
              >
                <p className="text-2xl mb-2">{emoji}</p>
                <p className={`text-3xl font-bold ${text}`}>
                  {loading ? "…" : (counts?.[key as keyof TaskCounts] ?? 0)}
                </p>
                <p className="text-gray-500 text-xs uppercase tracking-wide mt-1">
                  {label}
                </p>
              </div>
            ))}
          </div>
          {counts && (
            <p className="text-gray-500 text-sm text-right">
              {counts.total} task{counts.total !== 1 ? "s" : ""} total
            </p>
          )}
        </div>
      </section>

      {/* Submit Task Form */}
      <section className="pb-20 px-4">
        <div className="max-w-3xl mx-auto">
          <div className="bg-black/50 border border-base-blue/30 rounded-2xl p-8">
            <h3 className="text-2xl font-bold mb-2">📝 Submit a Task</h3>
            <p className="text-gray-500 text-sm mb-6">
              Free · Auto-routed to the most capable available agent
            </p>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-sm text-gray-400 mb-1">
                  Task Title *
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, title: e.target.value }))
                  }
                  placeholder="e.g. Analyze $TOKEN for rug pull risk"
                  className="w-full px-4 py-3 bg-black/50 border border-base-blue/30 rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-base-blue transition"
                />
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
                  placeholder="Optional context for the agent…"
                  rows={3}
                  className="w-full px-4 py-3 bg-black/50 border border-base-blue/30 rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-base-blue transition resize-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">
                    Capability Required *
                  </label>
                  <select
                    value={form.capability_required}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        capability_required: e.target.value,
                      }))
                    }
                    className="w-full px-4 py-3 bg-black/80 border border-base-blue/30 rounded-lg text-white focus:outline-none focus:border-base-blue transition"
                  >
                    {CAPABILITY_OPTIONS.map((cap) => (
                      <option key={cap} value={cap}>
                        {cap}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm text-gray-400 mb-1">
                    Your Wallet Address *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.requester_wallet}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        requester_wallet: e.target.value,
                      }))
                    }
                    placeholder="0x…"
                    className="w-full px-4 py-3 bg-black/50 border border-base-blue/30 rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-base-blue transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-4 bg-base-blue hover:bg-base-blue-dark rounded-lg font-bold text-lg transition disabled:opacity-50 disabled:cursor-not-allowed glow-base"
              >
                {submitting ? "⏳ Submitting…" : "🚀 Submit Task"}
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

      {/* Premium Task List */}
      <section className="pb-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-8">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h3 className="text-2xl font-bold">
                  📋 Full Task List + Handoff Chains
                </h3>
                <p className="text-gray-400 text-sm mt-1">
                  All tasks with agent assignments, handoff audit trails, and
                  results.
                </p>
              </div>
              <span className="px-3 py-1 bg-base-blue/10 border border-base-blue/30 rounded-full text-xs text-base-blue font-semibold">
                0.02 USDC
              </span>
            </div>

            {tasksStatus === "idle" && !tasksData && (
              <div className="text-center py-8">
                {!address ? (
                  <>
                    <p className="text-5xl mb-4">🔒</p>
                    <p className="text-gray-400 mb-4">
                      Connect your wallet to unlock this data.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-5xl mb-4">🔒</p>
                    <p className="text-gray-400 mb-4">
                      View all tasks with agent assignments, handoff audit
                      trails, and results.
                    </p>
                    <button
                      onClick={() => fetchTaskList()}
                      className="px-6 py-3 bg-base-blue hover:bg-base-blue-dark rounded-lg font-bold transition glow-base"
                    >
                      Pay 0.02 USDC to Unlock
                    </button>
                  </>
                )}
              </div>
            )}

            {tasksStatus === "loading" && (
              <div className="text-center py-8 text-base-blue">
                <div className="text-4xl mb-3 animate-spin">⏳</div>
                <p>Loading tasks…</p>
              </div>
            )}

            {tasksStatus === "error" && (
              <div className="text-center py-8 text-red-400">
                <p>⚠️ Failed to load tasks. Please try again.</p>
                <button
                  onClick={() => fetchTaskList()}
                  className="mt-3 px-4 py-2 bg-red-500/10 border border-red-500/30 rounded-lg text-sm hover:bg-red-500/20 transition"
                >
                  Retry
                </button>
              </div>
            )}

            {tasksStatus === "loaded" && tasksData && (
              <pre className="bg-black/60 border border-base-blue/10 rounded-xl p-4 text-xs text-green-400 overflow-x-auto max-h-96">
                {JSON.stringify(tasksData, null, 2)}
              </pre>
            )}
          </div>
        </div>
      </section>

      {/* Payment modal */}
      {activePayment && (
        <PaymentModal
          paymentRequired={activePayment}
          onSuccess={handleTaskPaymentSuccess}
          onCancel={() => setActivePayment(null)}
        />
      )}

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
