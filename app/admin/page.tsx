"use client";

import { useState } from "react";
import Link from "next/link";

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

const TASK_STATUS_COLORS: Record<string, string> = {
  pending: "bg-yellow-500/20 border-yellow-500/40 text-yellow-400",
  assigned: "bg-blue-500/20 border-blue-500/40 text-blue-400",
  in_progress: "bg-purple-500/20 border-purple-500/40 text-purple-400",
  completed: "bg-green-500/20 border-green-500/40 text-green-400",
  failed: "bg-red-500/20 border-red-500/40 text-red-400",
};

function StatusBadge({ status }: { status: string }) {
  const cls =
    TASK_STATUS_COLORS[status] ??
    "bg-gray-500/20 border-gray-500/40 text-gray-400";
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
    <div className="bg-black/50 border border-base-blue/20 rounded-xl p-5 mb-6">
      <h3 className="text-lg font-bold mb-1">{title}</h3>
      <p className="text-gray-600 text-xs font-mono mb-3">
        {"Sign: "}
        <span className="text-base-blue">
          devio:admin:{signPath}:{"<timestamp>"}
        </span>
        {" · endpoint: "}
        <span className="text-gray-500">{endpoint}</span>
      </p>
      <div className="flex flex-col sm:flex-row gap-2 mb-3">
        <input
          type="text"
          value={sig}
          onChange={(e) => setSig(e.target.value)}
          placeholder="0x… signature"
          className="flex-1 px-3 py-2 bg-black/50 border border-base-blue/30 rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-base-blue transition text-xs font-mono"
        />
        <input
          type="text"
          value={ts}
          onChange={(e) => setTs(e.target.value)}
          placeholder="Unix timestamp (s)"
          className="w-44 px-3 py-2 bg-black/50 border border-base-blue/30 rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-base-blue transition text-xs font-mono"
        />
        <button
          onClick={() => onLoad(sig, ts)}
          disabled={loading}
          className="px-4 py-2 bg-base-blue hover:bg-base-blue-dark rounded-lg font-semibold text-xs transition disabled:opacity-50 glow-base"
        >
          {loading ? "⏳" : "🔓 Load"}
        </button>
      </div>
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
              <Link href="/admin" className="text-base-blue font-semibold">
                Admin
              </Link>
              <Link
                href="/api"
                className="text-gray-300 hover:text-base-blue transition"
              >
                API
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Header */}
      <section className="pt-32 pb-10 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="inline-flex items-center space-x-2 px-4 py-2 bg-base-blue/10 border border-base-blue/30 rounded-full mb-6">
            <span className="text-base-blue text-sm font-semibold">
              🔐 ADMIN — MULTI-AGENT MONITORING
            </span>
          </div>
          <h2 className="text-4xl font-bold mb-4">
            Admin{" "}
            <span className="bg-gradient-base bg-clip-text text-transparent">
              Dashboard
            </span>
          </h2>
          <p className="text-gray-400 text-lg max-w-2xl">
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
          <div className="bg-yellow-500/5 border border-yellow-500/30 rounded-2xl p-6 mb-6">
            <h3 className="text-yellow-400 font-bold text-lg mb-2">
              🔐 Admin Access Required
            </h3>
            <p className="text-gray-400 text-sm mb-3">
              Each section below requires a wallet signature from the admin
              wallet
              {" ("}
              <code className="text-base-blue bg-black/50 px-1 rounded">
                0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e
              </code>
              {")."}
              {" Sign the canonical message "}
              <code className="text-base-blue bg-black/50 px-1 rounded">
                {"devio:admin:<path>:<timestamp>"}
              </code>
              {" where "}
              <code className="text-base-blue bg-black/50 px-1 rounded">
                {"<path>"}
              </code>
              {" is the full endpoint path and "}
              <code className="text-base-blue bg-black/50 px-1 rounded">
                {"<timestamp>"}
              </code>
              {" is a Unix timestamp in seconds (±5 min freshness window)."}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-mono text-gray-500">
              <div>
                {"Dashboard: "}
                <span className="text-base-blue">
                  {"devio:admin:/api/admin/dashboard:<ts>"}
                </span>
              </div>
              <div>
                {"Health: "}
                <span className="text-base-blue">
                  {"devio:admin:/api/admin/agents/health:<ts>"}
                </span>
              </div>
              <div>
                {"Audit: "}
                <span className="text-base-blue">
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
                  <div className="bg-black/30 border border-base-blue/10 rounded-lg p-4">
                    <p className="text-gray-500 text-xs uppercase mb-2">
                      Agent Stats
                    </p>
                    <p className="text-3xl font-bold text-white mb-1">
                      {dashboard.agents.total}
                    </p>
                    <div className="flex gap-3 text-xs">
                      <span className="text-green-400">
                        🟢 {dashboard.agents.active} active
                      </span>
                      <span className="text-gray-500">
                        ⚫ {dashboard.agents.inactive} inactive
                      </span>
                    </div>
                  </div>
                  <div className="bg-black/30 border border-base-blue/10 rounded-lg p-4 sm:col-span-1 lg:col-span-2">
                    <p className="text-gray-500 text-xs uppercase mb-2">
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
                        <span className="text-gray-600 text-sm">
                          No tasks yet
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="bg-black/30 border border-base-blue/10 rounded-lg p-4">
                    <p className="text-gray-500 text-xs uppercase mb-2">
                      Server
                    </p>
                    <p className="text-base-blue font-bold text-sm">
                      {formatUptime(dashboard.uptime)}
                    </p>
                    <p className="text-gray-500 text-xs mt-1">Uptime</p>
                    <p className="text-gray-400 text-xs mt-2 truncate">
                      {dashboard.network.name}
                    </p>
                    <p className="text-gray-600 text-xs font-mono">
                      {dashboard.network.caip2}
                    </p>
                  </div>
                </div>

                <p className="text-gray-400 text-sm font-semibold mb-2">
                  Recent Tasks
                </p>
                {dashboard.recentTasks.length === 0 ? (
                  <p className="text-gray-600 text-sm mb-4">No tasks found.</p>
                ) : (
                  <div className="overflow-x-auto mb-4">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-gray-500 text-xs uppercase border-b border-base-blue/10">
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
                            className="border-b border-base-blue/5 hover:bg-base-blue/5 transition"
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
                            <td className="py-2 pr-4 text-base-blue text-xs font-mono">
                              {task.capability_required}
                            </td>
                            <td className="py-2 pr-4 text-gray-400 text-xs">
                              {task.assigned_agent?.name ?? "—"}
                            </td>
                            <td className="py-2 text-gray-600 text-xs">
                              {new Date(task.created_at).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <p className="text-gray-400 text-sm font-semibold mb-2">
                  Recent Agent Registrations
                </p>
                {dashboard.recentAgents.length === 0 ? (
                  <p className="text-gray-600 text-sm">
                    No agents registered yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {dashboard.recentAgents.map((agent) => (
                      <div
                        key={agent.id}
                        className="flex items-center justify-between py-2 border-b border-base-blue/5"
                      >
                        <div>
                          <span className="text-white font-semibold text-sm">
                            {agent.name}
                          </span>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {agent.capabilities.map((cap) => (
                              <span
                                key={cap}
                                className="px-1.5 py-0.5 bg-base-blue/10 border border-base-blue/20 rounded text-xs text-base-blue"
                              >
                                {cap}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div className="text-right">
                          <StatusBadge status={agent.status} />
                          <p className="text-gray-600 text-xs mt-1">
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
                <p className="text-gray-600 text-sm">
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
                <p className="text-gray-600 text-sm">
                  No active agents with endpoint URLs.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-gray-500 text-xs uppercase border-b border-base-blue/10">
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
                          className="border-b border-base-blue/5 hover:bg-base-blue/5 transition"
                        >
                          <td className="py-2 pr-4 text-white font-medium">
                            {h.name}
                          </td>
                          <td
                            className="py-2 pr-4 text-gray-400 text-xs font-mono max-w-[200px] truncate"
                            title={h.endpoint_url ?? ""}
                          >
                            {h.endpoint_url ?? "—"}
                          </td>
                          <td className="py-2 pr-4">
                            {h.reachable === null ? (
                              <span className="text-gray-500 text-xs">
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
                          <td className="py-2 text-gray-500 text-xs">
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
                <p className="text-gray-600 text-sm">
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
                <p className="text-gray-600 text-sm">
                  No handoff activity yet.
                </p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {audit.map((entry, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-3 py-2 border-b border-base-blue/5"
                    >
                      <span className="text-base-blue text-lg mt-0.5">⟳</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-white text-sm font-medium truncate">
                            {entry.task_title}
                          </span>
                          <StatusBadge status={entry.task_status} />
                          <span className="text-gray-600 text-xs font-mono">
                            {entry.capability}
                          </span>
                        </div>
                        {entry.type && (
                          <p className="text-gray-500 text-xs mt-0.5">
                            {"Type: "}
                            <span className="text-base-blue">{entry.type}</span>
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
                          <p className="text-gray-600 text-xs">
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
                <p className="text-gray-600 text-sm">
                  Enter your signature above to load audit log.
                </p>
              )
            )}
          </AdminSection>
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
