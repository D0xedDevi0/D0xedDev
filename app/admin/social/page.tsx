"use client";

import { useEffect, useMemo, useState } from "react";
import PageContainer from "@/app/components/PageContainer";
import { useWallet } from "@/app/components/WalletProvider";

interface SocialMetrics {
  timestamp: string;
  social: {
    account: string;
    dryRun: boolean;
    schedulerEnabled: boolean;
    listenerEnabled: boolean;
    pollIntervalMinutes: number;
  };
  posting: {
    total: number;
    live: number;
    dryRun: number;
    posts24h: number;
    posts7d: number;
    lastPostAt: string | null;
    latest: Array<{
      tweetId?: string;
      text?: string;
      style?: string;
      platform?: string;
      dryRun?: boolean;
      postedAt?: string;
    }>;
  };
  engagement: {
    total: number;
    last24h: number;
    last7d: number;
    byType: Record<string, number>;
    byType24h: Record<string, number>;
    latest: Array<{
      tweetId?: string;
      type?: string;
      targetTweetId?: string;
      replyText?: string;
      reason?: string;
      timestamp?: string;
    }>;
  };
  safety: {
    killSwitch?: Record<string, unknown>;
    circuitBreaker?: Record<string, unknown>;
  };
  watchlist: {
    version: number | null;
    updatedAt: string | null;
    handles: string[];
    lanes: Record<string, { label: string; priority: string; handles: string[]; topics: string[] }>;
    engagementPolicy: Record<string, unknown>;
  };
  learning: Record<string, unknown>;
}

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function formatDate(value?: string | null) {
  if (!value) return "—";
  const time = new Date(value);
  if (Number.isNaN(time.getTime())) return "—";
  return time.toLocaleString();
}

function shortId(value?: string) {
  if (!value) return "—";
  if (value.length <= 12) return value;
  return `${value.slice(0, 6)}…${value.slice(-5)}`;
}

function MetricCard({ label, value, detail, hot }: { label: string; value: string | number; detail?: string; hot?: boolean }) {
  return (
    <div className={cx(
      "relative overflow-hidden rounded-2xl border p-5",
      hot ? "border-base-blue/60 bg-base-blue/10 shadow-[0_0_45px_rgba(0,82,255,0.18)]" : "border-white/10 bg-white/[0.035]",
    )}>
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-base-blue to-transparent" />
      <p className="text-xs uppercase tracking-[0.24em] text-white/40">{label}</p>
      <p className="mt-3 text-3xl font-black text-white">{value}</p>
      {detail && <p className="mt-2 text-sm text-white/45">{detail}</p>}
    </div>
  );
}

function StatusPill({ active, label }: { active: boolean; label: string }) {
  return (
    <span className={cx(
      "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-[0.16em]",
      active ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300" : "border-red-400/40 bg-red-400/10 text-red-300",
    )}>
      <span className={cx("h-2 w-2 rounded-full", active ? "bg-emerald-300" : "bg-red-300")} />
      {label}
    </span>
  );
}

export default function OpsDashboardPage() {
  const { address, connect, isConnecting, signMessage } = useWallet();
  const [metrics, setMetrics] = useState<SocialMetrics | null>(null);
  const [signature, setSignature] = useState("");
  const [timestamp, setTimestamp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const message = useMemo(() => {
    if (!timestamp) return "";
    return `devio:admin:/api/admin/social/metrics:${timestamp}`;
  }, [timestamp]);

  const isAdminConnected = address?.toLowerCase() === "0xb39e7b3ff1fa1e18a2235494a0115e84ecef999e";

  const loadMetrics = async (sig = signature, ts = timestamp) => {
    if (!sig || !ts) {
      setError("Connect Cody/Scott admin wallet and sign the metrics message first.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/social/metrics?sig=${encodeURIComponent(sig)}&ts=${encodeURIComponent(ts)}`);
      const data = await res.json();
      if (data.status !== "success") throw new Error(data.message || "Metrics request failed.");
      setMetrics(data.data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const signAndLoad = async () => {
    if (!address) {
      connect?.();
      return;
    }
    if (!signMessage) {
      setError("Wallet signer is unavailable. Reconnect wallet and try again.");
      return;
    }
    const ts = String(Math.floor(Date.now() / 1000));
    const msg = `devio:admin:/api/admin/social/metrics:${ts}`;
    setLoading(true);
    setError(null);
    try {
      const sig = await signMessage({ message: msg });
      setTimestamp(ts);
      setSignature(sig);
      await loadMetrics(sig, ts);
    } catch (err) {
      setError((err as Error).message || "Signature rejected.");
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!signature || !timestamp) return;
    const id = setInterval(() => loadMetrics(), 60_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, timestamp]);

  return (
    <PageContainer activePage="admin">
      <section className="min-h-screen px-4 pb-16 pt-28">
        <div className="mx-auto max-w-7xl">
          <div className="relative overflow-hidden rounded-[2rem] border border-base-blue/25 bg-[radial-gradient(circle_at_top_left,rgba(0,82,255,0.28),transparent_35%),linear-gradient(135deg,rgba(255,255,255,0.08),rgba(255,255,255,0.02))] p-8 shadow-[0_0_80px_rgba(0,82,255,0.16)]">
            <div className="absolute right-[-10%] top-[-35%] h-80 w-80 rounded-full bg-base-blue/20 blur-3xl" />
            <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-base-blue/35 bg-base-blue/10 px-4 py-2 text-xs font-black uppercase tracking-[0.22em] text-base-blue-light">
                  🟦 Cody / Scott Private Ops
                </div>
                <h1 className="max-w-4xl text-4xl font-black tracking-[-0.04em] text-white sm:text-6xl">
                  Devio Social Command Center
                </h1>
                <p className="mt-4 max-w-2xl text-lg text-white/55">
                  Live X listener, posting cadence, safety rails, watchlist lanes, and latest public engagement receipts — wallet-gated for the trusted admin crew.
                </p>
              </div>
              <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-black/35 p-4 backdrop-blur">
                <div className="flex flex-wrap gap-2">
                  <StatusPill active={Boolean(metrics?.social.listenerEnabled)} label="listener" />
                  <StatusPill active={!metrics?.social.dryRun} label={metrics?.social.dryRun ? "dry run" : "live"} />
                  <StatusPill active={Boolean(isAdminConnected)} label="admin wallet" />
                </div>
                <button
                  onClick={signAndLoad}
                  disabled={loading || isConnecting}
                  className="rounded-xl bg-gradient-base px-5 py-3 text-sm font-black uppercase tracking-[0.16em] text-white shadow-[0_0_30px_rgba(0,82,255,0.35)] transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? "Loading…" : address ? "Sign & Load Metrics" : "Connect Wallet"}
                </button>
                {message && <p className="max-w-md break-all font-mono text-[11px] text-white/35">{message}</p>}
              </div>
            </div>
          </div>

          {error && (
            <div className="mt-6 rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-200">
              {error}
            </div>
          )}

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard label="Posts 24h" value={metrics?.posting.posts24h ?? "—"} detail={`${metrics?.posting.posts7d ?? "—"} in 7d`} hot />
            <MetricCard label="Engagement 24h" value={metrics?.engagement.last24h ?? "—"} detail={`${metrics?.engagement.last7d ?? "—"} in 7d`} hot />
            <MetricCard label="Watch Handles" value={metrics?.watchlist.handles.length ?? "—"} detail={metrics?.watchlist.updatedAt ? `updated ${formatDate(metrics.watchlist.updatedAt)}` : "public lanes"} />
            <MetricCard label="Poll Cadence" value={metrics ? `${metrics.social.pollIntervalMinutes}m` : "—"} detail={metrics?.social.account ?? "@D0xedDevi0"} />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-5 lg:col-span-2">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-xl font-black text-white">Latest Posts</h2>
                <span className="text-xs uppercase tracking-[0.2em] text-white/35">receipts</span>
              </div>
              <div className="space-y-3">
                {(metrics?.posting.latest ?? []).length === 0 && <p className="text-sm text-white/40">No post receipts loaded yet.</p>}
                {metrics?.posting.latest.map((post, i) => (
                  <div key={`${post.tweetId ?? i}`} className="rounded-2xl border border-base-blue/10 bg-black/25 p-4">
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-white/35">
                      <span className="rounded-full bg-base-blue/10 px-2 py-1 text-base-blue-light">{post.style ?? "post"}</span>
                      <span>{post.platform ?? "twitter"}</span>
                      <span>{formatDate(post.postedAt)}</span>
                      <span>{post.dryRun ? "dry-run" : "live"}</span>
                      {post.tweetId && <span className="font-mono">{shortId(post.tweetId)}</span>}
                    </div>
                    <p className="text-sm leading-6 text-white/75">{post.text ?? "—"}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-5">
              <h2 className="mb-4 text-xl font-black text-white">Safety Rails</h2>
              <div className="space-y-3 text-sm">
                <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
                  <p className="text-white/40">Kill Switch</p>
                  <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap text-xs text-white/65">{JSON.stringify(metrics?.safety.killSwitch ?? {}, null, 2)}</pre>
                </div>
                <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
                  <p className="text-white/40">Circuit Breaker</p>
                  <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap text-xs text-white/65">{JSON.stringify(metrics?.safety.circuitBreaker ?? {}, null, 2)}</pre>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-5">
              <h2 className="mb-4 text-xl font-black text-white">Engagement Feed</h2>
              <div className="space-y-3">
                {(metrics?.engagement.latest ?? []).length === 0 && <p className="text-sm text-white/40">No engagement receipts loaded yet.</p>}
                {metrics?.engagement.latest.map((entry, i) => (
                  <div key={`${entry.tweetId ?? i}`} className="rounded-2xl border border-white/10 bg-black/25 p-4">
                    <div className="mb-2 flex flex-wrap gap-2 text-xs text-white/35">
                      <span className="rounded-full bg-white/10 px-2 py-1 text-white/70">{entry.type ?? "event"}</span>
                      <span>{formatDate(entry.timestamp)}</span>
                      <span className="font-mono">target {shortId(entry.targetTweetId)}</span>
                    </div>
                    <p className="text-sm text-white/70">{entry.replyText || entry.reason || "—"}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-5">
              <h2 className="mb-4 text-xl font-black text-white">Watchlist Lanes</h2>
              <div className="space-y-3">
                {Object.entries(metrics?.watchlist.lanes ?? {}).map(([id, lane]) => (
                  <div key={id} className="rounded-2xl border border-base-blue/10 bg-black/25 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-bold text-white">{lane.label}</p>
                      <span className="rounded-full border border-base-blue/25 bg-base-blue/10 px-2 py-1 text-xs uppercase tracking-[0.16em] text-base-blue-light">{lane.priority}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {lane.handles.map((handle) => (
                        <span key={handle} className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/70">@{handle.replace(/^@/, "")}</span>
                      ))}
                    </div>
                    <p className="mt-3 text-xs text-white/35">{lane.topics.join(" • ")}</p>
                  </div>
                ))}
                {!metrics && <p className="text-sm text-white/40">Sign in to load public watchlist lanes.</p>}
              </div>
            </div>
          </div>
        </div>
      </section>
    </PageContainer>
  );
}
