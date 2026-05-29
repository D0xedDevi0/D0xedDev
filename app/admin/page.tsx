"use client";

import { useState } from "react";
import PageContainer from "@/app/components/PageContainer";
import { useWallet } from "@/app/components/WalletProvider";
import { TASK_STATUS_COLORS } from "@/app/lib/constants";

const ADMIN_WALLET_LIST = (
  process.env.NEXT_PUBLIC_TRUSTED_ADMIN_WALLETS ||
  process.env.NEXT_PUBLIC_TRUSTED_ADMIN_WALLET ||
  ""
)
  .split(",")
  .map((a) => a.trim())
  .filter(Boolean);

const ADMIN_WALLETS = new Set(ADMIN_WALLET_LIST.map((a) => a.toLowerCase()));
const ADMIN_WALLET_LABEL = ADMIN_WALLET_LIST.join(", ");
const HAS_ADMIN_WALLET_CONFIG = ADMIN_WALLET_LIST.length > 0;
const ADMIN_WALLET_NOUN =
  ADMIN_WALLET_LIST.length > 1 ? "admin wallets" : "admin wallet";
const ADMIN_WALLET_STATUS_LABEL =
  ADMIN_WALLET_LIST.length > 1
    ? "Required admin wallets"
    : "Required admin wallet";

interface AgentStats {
  total: number;
  active: number;
  inactive: number;
}

interface TaskCounts {
  [status: string]: number;
}

interface RecentTask {
  id: string;
  title: string;
  status: string;
  capability_required: string;
  created_at: string;
  assigned_agent: { id: string; name: string } | null;
}

interface RecentAgent {
  id: string;
  name: string;
  status: string;
  capabilities: string[];
  created_at: string;
}

interface DashboardData {
  agents: AgentStats;
  tasks: TaskCounts;
  recentTasks: RecentTask[];
  recentAgents: RecentAgent[];
  uptime: number;
  network: { name: string; caip2: string };
}

interface HealthEntry {
  agent_id: string;
  name: string;
  endpoint_url: string | null;
  reachable: boolean | null;
  response_time_ms?: number;
  error?: string;
}

interface AuditEntry {
  task_id: string;
  task_title: string;
  task_status: string;
  capability: string;
  timestamp?: string;
  type?: string;
  agent_id?: string;
}

function StatusBadge({ status }: { status: string }) {
  const cls =
    TASK_STATUS_COLORS[status] ??
    "bg-cyan-300/10 border-cyan-300/30 text-cyan-100";
  return (
    <span
      className={`px-2 py-0.5 border rounded-full text-xs font-semibold uppercase ${cls}`}
    >
      {status}
    </span>
  );
}

function formatUptime(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return `${h}h ${m}m ${s}s`;
}

function RuntimeStatusCard() {
  return (
    <div className="admin-panel mb-6 grid gap-4 p-5 md:grid-cols-[1.2fr_1fr]">
      <div>
        <p className="text-xs font-black uppercase tracking-[0.18em] text-cyan-100/70">
          Runtime readiness
        </p>
        <h3 className="mt-2 text-xl font-black text-cyan-50">
          Admin shell online · x402 backend guarded
        </h3>
        <p className="admin-readable-muted mt-2 text-sm leading-6">
          If signed admin widgets report "x402 backend unreachable", the cockpit
          is still rendering correctly. The next ops move is checking
          X402_SERVER_URL, the x402 process, and reverse-proxy reachability from
          the deployed Next.js runtime.
        </p>
      </div>
      <div className="grid gap-2 text-xs font-mono">
        <div className="rounded-2xl border border-emerald-300/20 bg-emerald-300/10 px-4 py-3 text-emerald-100">
          ✅ Admin shell online
        </div>
        <div className="rounded-2xl border border-cyan-300/16 bg-cyan-300/8 px-4 py-3 text-cyan-100/78">
          🔐 Wallet-signed data sections stay gated
        </div>
        <div className="rounded-2xl border border-amber-300/20 bg-amber-300/10 px-4 py-3 text-amber-100">
          🛠️ x402 backend unreachable = runtime wiring, not UI failure
        </div>
      </div>
    </div>
  );
}

/** Reusable signature input row + fetch button for a single admin section. */
function AdminSection({
  title,
  endpoint,
  signPath,
  onLoad,
  loading,
  error,
  children,
}: {
  title: string;
  endpoint: string;
  signPath: string;
  onLoad: (sig: string, ts: string) => void;
  loading: boolean;
  error: string | null;
  children: React.ReactNode;
}) {
  const [sig, setSig] = useState("");
  const [ts, setTs] = useState("");
  return (
    <div className="admin-panel p-5 mb-6">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-lg font-bold mb-1">{title}</h3>
          <p className="admin-readable-muted text-xs font-mono">
            {"Primary flow: use the top wallet button. Endpoint: "}
            <span className="text-cyan-100/62">{endpoint}</span>
          </p>
        </div>
        <span className="w-fit rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1 text-[0.65rem] font-black uppercase tracking-[0.12em] text-cyan-100">
          Wallet gated
        </span>
      </div>
      <details className="mb-3 rounded-2xl border border-cyan-300/14 bg-black/25 p-3">
        <summary className="cursor-pointer text-xs font-black uppercase tracking-[0.14em] text-cyan-100/75 transition hover:text-white">
          Advanced manual signing
        </summary>
        <p className="admin-readable-muted mt-3 text-xs font-mono">
          {"Sign: "}
          <span className="admin-code-accent">
            devio:admin:{signPath}:{"<timestamp>"}
          </span>
          {" · endpoint: "}
          <span className="text-cyan-100/62">{endpoint}</span>
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={sig}
            onChange={(e) => setSig(e.target.value)}
            placeholder="0x… signature"
            className="flex-1 px-3 py-2 bg-black/35 border border-cyan-300/24 rounded-xl text-cyan-50 placeholder-cyan-100/38 focus:outline-none focus:border-cyan-300/75 focus:ring-2 focus:ring-cyan-300/15 transition text-xs font-mono"
          />
          <input
            type="text"
            value={ts}
            onChange={(e) => setTs(e.target.value)}
            placeholder="Unix timestamp (s)"
            className="w-44 px-3 py-2 bg-black/35 border border-cyan-300/24 rounded-xl text-cyan-50 placeholder-cyan-100/38 focus:outline-none focus:border-cyan-300/75 focus:ring-2 focus:ring-cyan-300/15 transition text-xs font-mono"
          />
          <button
            onClick={() => onLoad(sig, ts)}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-cyan-300 text-black hover:bg-white font-bold text-xs transition disabled:opacity-50 shadow-[0_0_24px_rgba(0,212,255,0.24)]"
          >
            {loading ? "⏳" : "🔓 Load manually"}
          </button>
        </div>
      </details>
      {error && (
        <p className="mb-3 text-red-400 text-xs bg-red-500/10 border border-red-500/20 rounded px-3 py-2">
          ❌ {error}
        </p>
      )}
      {children}
    </div>
  );
}

export default function AdminPage() {
  const { address, connect, isConnecting, signMessage } = useWallet();
  const isAdminConnected = ADMIN_WALLETS.has(address?.toLowerCase() ?? "");

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [dashLoading, setDashLoading] = useState(false);
  const [dashError, setDashError] = useState<string | null>(null);

  const [health, setHealth] = useState<HealthEntry[] | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthError, setHealthError] = useState<string | null>(null);

  const [audit, setAudit] = useState<AuditEntry[] | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const loadDashboard = async (sig: string, ts: string) => {
    if (!sig.trim() || !ts.trim()) {
      setDashError("Signature and timestamp required.");
      return;
    }
    setDashLoading(true);
    setDashError(null);
    try {
      const res = await fetch(
        `/api/admin/dashboard?sig=${encodeURIComponent(sig.trim())}&ts=${encodeURIComponent(ts.trim())}`,
      );
      const data = await res.json();
      if (data.status === "success") setDashboard(data.data);
      else setDashError(data.message || "Failed.");
    } catch {
      setDashError("Could not reach the API.");
    }
    setDashLoading(false);
  };

  const loadHealth = async (sig: string, ts: string) => {
    if (!sig.trim() || !ts.trim()) {
      setHealthError("Signature and timestamp required.");
      return;
    }
    setHealthLoading(true);
    setHealthError(null);
    try {
      const res = await fetch(
        `/api/admin/agents/health?sig=${encodeURIComponent(sig.trim())}&ts=${encodeURIComponent(ts.trim())}`,
      );
      const data = await res.json();
      if (data.status === "success") setHealth(data.data);
      else setHealthError(data.message || "Failed.");
    } catch {
      setHealthError("Could not reach the API.");
    }
    setHealthLoading(false);
  };

  const loadAudit = async (sig: string, ts: string) => {
    if (!sig.trim() || !ts.trim()) {
      setAuditError("Signature and timestamp required.");
      return;
    }
    setAuditLoading(true);
    setAuditError(null);
    try {
      const res = await fetch(
        `/api/admin/audit-log?sig=${encodeURIComponent(sig.trim())}&ts=${encodeURIComponent(ts.trim())}`,
      );
      const data = await res.json();
      if (data.status === "success") setAudit(data.data);
      else setAuditError(data.message || "Failed.");
    } catch {
      setAuditError("Could not reach the API.");
    }
    setAuditLoading(false);
  };

  const signAndLoad = async (
    path: string,
    loader: (sig: string, ts: string) => Promise<void>,
    setError: (message: string | null) => void,
  ) => {
    const ts = String(Math.floor(Date.now() / 1000));
    const message = `devio:admin:${path}:${ts}`;
    try {
      const signature = await signMessage(message);
      await loader(signature, ts);
    } catch (err) {
      const reason =
        err instanceof Error && err.message
          ? err.message
          : "Wallet signature was rejected or unavailable.";
      setError(reason);
    }
  };

  const loadAllWithAdminWallet = async () => {
    if (!isAdminConnected) {
      const message = !HAS_ADMIN_WALLET_CONFIG
        ? "No admin wallet configured. Set NEXT_PUBLIC_TRUSTED_ADMIN_WALLETS or NEXT_PUBLIC_TRUSTED_ADMIN_WALLET."
        : `Connect required ${ADMIN_WALLET_NOUN} before loading data.`;
      setDashError(message);
      setHealthError(message);
      setAuditError(message);
      return;
    }

    const ts = String(Math.floor(Date.now() / 1000));
    const dashboardMessage = `devio:admin:/api/admin/dashboard:${ts}`;
    try {
      const dashboardSig = await signMessage(dashboardMessage);
      await loadDashboard(dashboardSig, ts);
    } catch (err) {
      const reason =
        err instanceof Error && err.message
          ? err.message
          : "Wallet signature was rejected or unavailable.";
      setDashError(reason);
    }

    await signAndLoad("/api/admin/agents/health", loadHealth, setHealthError);
    await signAndLoad("/api/admin/audit-log", loadAudit, setAuditError);
  };

  return (
    <PageContainer activePage="admin">
      {/* Header */}
      <section className="pt-36 pb-10 px-4 relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(circle_at_20%_0%,rgba(0,212,255,0.18),transparent_38%),radial-gradient(circle_at_80%_10%,rgba(0,82,255,0.16),transparent_35%)]" />
        <div className="max-w-7xl mx-auto relative">
          <div className="inline-flex items-center space-x-2 px-4 py-2 bg-cyan-300/14 border border-cyan-200/40 rounded-full mb-6 shadow-[0_0_28px_rgba(0,212,255,0.14)]">
            <span className="text-cyan-50 text-sm font-black tracking-[0.14em]">
              🔐 ADMIN — MULTI-AGENT MONITORING
            </span>
          </div>
          <div className="mb-5 grid max-w-3xl grid-cols-1 gap-2 text-xs font-mono text-cyan-100/72 sm:grid-cols-3">
            <span className="rounded-full border border-cyan-300/16 bg-cyan-300/7 px-3 py-2">
              Live product preview
            </span>
            <span className="rounded-full border border-cyan-300/16 bg-cyan-300/7 px-3 py-2">
              Wallet-gated by design
            </span>
            <span className="rounded-full border border-cyan-300/16 bg-cyan-300/7 px-3 py-2">
              Receipts over promises
            </span>
          </div>
          <h2 className="text-5xl md:text-6xl font-black mb-5 tracking-[-0.055em] leading-[0.95]">
            Admin
            <span className="bg-gradient-to-r from-cyan-200 via-white to-base-blue-light bg-clip-text text-transparent">
              {" Dashboard"}
            </span>
          </h2>
          <p className="text-cyan-50/82 text-lg max-w-2xl leading-8">
            Monitor multi-agent runs, task routing, agent health, and handoff
            chains. Each section requires a separate admin wallet ECDSA
            signature for its specific endpoint path.
          </p>
        </div>
      </section>

      {/* Content */}
      <section className="pb-8 px-4">
        <div className="max-w-7xl mx-auto">
          {/* Signature Guide Banner */}
          <RuntimeStatusCard />

          <div className="admin-panel admin-panel-warm p-5 mb-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.18em] text-cyan-100/70">
                  Wallet session
                </p>
                <h3 className="mt-1 text-lg font-black text-cyan-50">
                  {isAdminConnected
                    ? "Admin wallet connected"
                    : !HAS_ADMIN_WALLET_CONFIG
                      ? "No admin wallet configured"
                      : address
                        ? "Connected wallet is not authorized"
                        : `Connect required ${ADMIN_WALLET_NOUN}`}
                </h3>
                <p className="admin-readable-muted mt-2 text-sm leading-6">
                  The dashboard now signs fresh endpoint-specific messages in
                  the browser; no more manual signature paste-in for normal ops.
                </p>
                {address && (
                  <p className="mt-2 text-xs font-mono text-cyan-100/70">
                    Connected: {address}
                  </p>
                )}
                <div className="mt-4 grid grid-cols-1 gap-2 text-xs font-mono text-cyan-100/75 sm:grid-cols-3">
                  <div className="rounded-2xl border border-cyan-300/16 bg-black/25 px-3 py-2">
                    <span className="block text-[0.62rem] font-black uppercase tracking-[0.14em] text-cyan-100/48">
                      {ADMIN_WALLET_STATUS_LABEL}
                    </span>
                    <span className="mt-1 block truncate text-cyan-50">
                      {ADMIN_WALLET_LABEL || "No admin wallet configured"}
                    </span>
                  </div>
                  <div className="rounded-2xl border border-cyan-300/16 bg-black/25 px-3 py-2">
                    <span className="block text-[0.62rem] font-black uppercase tracking-[0.14em] text-cyan-100/48">
                      Auth state
                    </span>
                    <span
                      className={
                        isAdminConnected
                          ? "mt-1 block text-emerald-200"
                          : address
                            ? "mt-1 block text-amber-200"
                            : "mt-1 block text-cyan-100/62"
                      }
                    >
                      {isAdminConnected
                        ? "Authorized"
                        : address
                          ? "Wrong wallet"
                          : "Wallet not connected"}
                    </span>
                  </div>
                  <div className="rounded-2xl border border-cyan-300/16 bg-black/25 px-3 py-2">
                    <span className="block text-[0.62rem] font-black uppercase tracking-[0.14em] text-cyan-100/48">
                      Backend reachability
                    </span>
                    <span className="mt-1 block text-cyan-50">
                      Shell online · data may be degraded
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                {!address && (
                  <button
                    onClick={connect}
                    disabled={isConnecting}
                    className="rounded-xl bg-cyan-300 px-4 py-2 text-xs font-black text-black shadow-[0_0_24px_rgba(0,212,255,0.24)] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isConnecting ? "Connecting…" : "Connect Admin Wallet"}
                  </button>
                )}
                <button
                  onClick={loadAllWithAdminWallet}
                  disabled={
                    !isAdminConnected ||
                    dashLoading ||
                    healthLoading ||
                    auditLoading
                  }
                  className="rounded-xl bg-white px-4 py-2 text-xs font-black text-black shadow-[0_0_24px_rgba(255,255,255,0.18)] transition hover:bg-cyan-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {dashLoading || healthLoading || auditLoading
                    ? "Signing & Loading…"
                    : "Sign Admin Wallet & Load Dashboard"}
                </button>
              </div>
            </div>
          </div>

          <div className="admin-panel admin-panel-warm p-6 mb-6">
            <h3 className="text-cyan-50 font-bold text-lg mb-2">
              🔐 Admin Access Required
            </h3>
            <p className="admin-readable-muted text-sm mb-3">
              Normal ops use the wallet-connected action above: connect the
              required {ADMIN_WALLET_NOUN}, sign in-browser, and load the
              dashboard without copy-pasting signatures. The canonical message
              format remains available under each section's Advanced manual
              signing panel for break-glass debugging.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-mono text-cyan-100/72">
              <div>
                {"Dashboard: "}
                <span className="admin-code-accent">
                  {"devio:admin:/api/admin/dashboard:<ts>"}
                </span>
              </div>
              <div>
                {"Health: "}
                <span className="admin-code-accent">
                  {"devio:admin:/api/admin/agents/health:<ts>"}
                </span>
              </div>
              <div>
                {"Audit: "}
                <span className="admin-code-accent">
                  {"devio:admin:/api/admin/audit-log:<ts>"}
                </span>
              </div>
            </div>
          </div>

          {/* Dashboard Section */}
          <AdminSection
            title="📊 Dashboard Overview"
            endpoint="GET /api/admin/dashboard"
            signPath="/api/admin/dashboard"
            onLoad={loadDashboard}
            loading={dashLoading}
            error={dashError}
          >
            {dashboard ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
                  <div className="rounded-2xl border border-cyan-300/12 bg-white/[0.035] p-4 shadow-[inset_0_0_24px_rgba(0,212,255,0.035)]">
                    <p className="text-cyan-100/62 text-xs uppercase mb-2">
                      Agent Stats
                    </p>
                    <p className="text-3xl font-bold text-white mb-1">
                      {dashboard.agents.total}
                    </p>
                    <div className="flex gap-3 text-xs">
                      <span className="text-green-400">
                        🟢 {dashboard.agents.active} active
                      </span>
                      <span className="text-cyan-100/62">
                        ⚫ {dashboard.agents.inactive} inactive
                      </span>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-cyan-300/12 bg-white/[0.035] p-4 shadow-[inset_0_0_24px_rgba(0,212,255,0.035)] sm:col-span-1 lg:col-span-2">
                    <p className="text-cyan-100/62 text-xs uppercase mb-2">
                      Task Stats
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(dashboard.tasks).map(
                        ([status, count]) => (
                          <div key={status} className="flex items-center gap-1">
                            <StatusBadge status={status} />
                            <span className="text-white font-bold text-sm">
                              {count}
                            </span>
                          </div>
                        ),
                      )}
                      {Object.keys(dashboard.tasks).length === 0 && (
                        <span className="admin-readable-muted text-sm">
                          No tasks yet
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-cyan-300/12 bg-white/[0.035] p-4 shadow-[inset_0_0_24px_rgba(0,212,255,0.035)]">
                    <p className="text-cyan-100/62 text-xs uppercase mb-2">
                      Server
                    </p>
                    <p className="admin-code-accent font-bold text-sm">
                      {formatUptime(dashboard.uptime)}
                    </p>
                    <p className="text-cyan-100/62 text-xs mt-1">Uptime</p>
                    <p className="text-cyan-100/72 text-xs mt-2 truncate">
                      {dashboard.network.name}
                    </p>
                    <p className="admin-readable-muted text-xs font-mono">
                      {dashboard.network.caip2}
                    </p>
                  </div>
                </div>

                <p className="text-cyan-50/86 text-sm font-semibold mb-2">
                  Recent Tasks
                </p>
                {dashboard.recentTasks.length === 0 ? (
                  <p className="admin-readable-muted text-sm mb-4">
                    No tasks found.
                  </p>
                ) : (
                  <div className="overflow-x-auto mb-4">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-cyan-100/62 text-xs uppercase border-b border-cyan-300/12">
                          <th className="text-left pb-2 pr-4">Title</th>
                          <th className="text-left pb-2 pr-4">Status</th>
                          <th className="text-left pb-2 pr-4">Capability</th>
                          <th className="text-left pb-2 pr-4">Agent</th>
                          <th className="text-left pb-2">Created</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dashboard.recentTasks.map((task) => (
                          <tr
                            key={task.id}
                            className="border-b border-cyan-300/10 hover:bg-cyan-300/7 transition"
                          >
                            <td
                              className="py-2 pr-4 text-white max-w-[200px] truncate"
                              title={task.title}
                            >
                              {task.title}
                            </td>
                            <td className="py-2 pr-4">
                              <StatusBadge status={task.status} />
                            </td>
                            <td className="py-2 pr-4 admin-code-accent text-xs font-mono">
                              {task.capability_required}
                            </td>
                            <td className="py-2 pr-4 text-cyan-100/72 text-xs">
                              {task.assigned_agent?.name ?? "—"}
                            </td>
                            <td className="py-2 admin-readable-muted text-xs">
                              {new Date(task.created_at).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <p className="text-cyan-50/86 text-sm font-semibold mb-2">
                  Recent Agent Registrations
                </p>
                {dashboard.recentAgents.length === 0 ? (
                  <p className="admin-readable-muted text-sm">
                    No agents registered yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {dashboard.recentAgents.map((agent) => (
                      <div
                        key={agent.id}
                        className="flex items-center justify-between py-2 border-b border-cyan-300/10"
                      >
                        <div>
                          <span className="text-white font-semibold text-sm">
                            {agent.name}
                          </span>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {agent.capabilities.map((cap) => (
                              <span
                                key={cap}
                                className="px-1.5 py-0.5 bg-base-blue/10 border border-base-blue/20 rounded text-xs admin-code-accent"
                              >
                                {cap}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div className="text-right">
                          <StatusBadge status={agent.status} />
                          <p className="admin-readable-muted text-xs mt-1">
                            {new Date(agent.created_at).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              !dashLoading &&
              !dashError && (
                <p className="admin-readable-muted text-sm">
                  Enter your signature above to load dashboard data.
                </p>
              )
            )}
          </AdminSection>

          {/* Agent Health Section */}
          <AdminSection
            title="💓 Agent Health"
            endpoint="GET /api/admin/agents/health"
            signPath="/api/admin/agents/health"
            onLoad={loadHealth}
            loading={healthLoading}
            error={healthError}
          >
            {health ? (
              health.length === 0 ? (
                <p className="admin-readable-muted text-sm">
                  No active agents with endpoint URLs.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-cyan-100/62 text-xs uppercase border-b border-cyan-300/12">
                        <th className="text-left pb-2 pr-4">Agent</th>
                        <th className="text-left pb-2 pr-4">Endpoint</th>
                        <th className="text-left pb-2 pr-4">Status</th>
                        <th className="text-left pb-2">Response Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {health.map((h) => (
                        <tr
                          key={h.agent_id}
                          className="border-b border-cyan-300/10 hover:bg-cyan-300/7 transition"
                        >
                          <td className="py-2 pr-4 text-white font-medium">
                            {h.name}
                          </td>
                          <td
                            className="py-2 pr-4 text-cyan-100/72 text-xs font-mono max-w-[200px] truncate"
                            title={h.endpoint_url ?? ""}
                          >
                            {h.endpoint_url ?? "—"}
                          </td>
                          <td className="py-2 pr-4">
                            {h.reachable === null ? (
                              <span className="text-cyan-100/62 text-xs">
                                ⚫ No endpoint
                              </span>
                            ) : h.reachable ? (
                              <span className="text-green-400 text-xs">
                                🟢 Reachable
                              </span>
                            ) : (
                              <span
                                className="text-red-400 text-xs"
                                title={h.error}
                              >
                                🔴 Unreachable
                              </span>
                            )}
                          </td>
                          <td className="py-2 text-cyan-100/62 text-xs">
                            {h.response_time_ms != null
                              ? `${h.response_time_ms}ms`
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : (
              !healthLoading &&
              !healthError && (
                <p className="admin-readable-muted text-sm">
                  Enter your signature above to load agent health data.
                </p>
              )
            )}
          </AdminSection>

          {/* Audit Log Section */}
          <AdminSection
            title="📜 Recent Multi-Agent Activity"
            endpoint="GET /api/admin/audit-log"
            signPath="/api/admin/audit-log"
            onLoad={loadAudit}
            loading={auditLoading}
            error={auditError}
          >
            {audit ? (
              audit.length === 0 ? (
                <p className="admin-readable-muted text-sm">
                  No handoff activity yet.
                </p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {audit.map((entry, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-3 py-2 border-b border-cyan-300/10"
                    >
                      <span className="admin-code-accent text-lg mt-0.5">
                        ⟳
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-white text-sm font-medium truncate">
                            {entry.task_title}
                          </span>
                          <StatusBadge status={entry.task_status} />
                          <span className="admin-readable-muted text-xs font-mono">
                            {entry.capability}
                          </span>
                        </div>
                        {entry.type && (
                          <p className="text-cyan-100/62 text-xs mt-0.5">
                            {"Type: "}
                            <span className="admin-code-accent">
                              {entry.type}
                            </span>
                            {entry.agent_id && (
                              <>
                                {" · Agent: "}
                                <span className="font-mono">
                                  {entry.agent_id}
                                </span>
                              </>
                            )}
                          </p>
                        )}
                        {entry.timestamp && (
                          <p className="admin-readable-muted text-xs">
                            {new Date(entry.timestamp).toLocaleString()}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : (
              !auditLoading &&
              !auditError && (
                <p className="admin-readable-muted text-sm">
                  Enter your signature above to load audit log.
                </p>
              )
            )}
          </AdminSection>
        </div>
      </section>
    </PageContainer>
  );
}
