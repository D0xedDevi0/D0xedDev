"use client";

import { useEffect, useMemo, useState } from "react";
import PageContainer from "@/app/components/PageContainer";
import { useWallet } from "@/app/components/WalletProvider";

type ReplyQueueStatus = "pending" | "approved" | "rejected" | "regenerated" | "unsafe" | "posted";

interface ReplyQueueItem {
  id: string;
  mentionId: string;
  mentionAuthor: string;
  mentionText: string;
  proposedReply: string;
  riskFlags: string[];
  styleTag: string;
  confidence: number;
  status: ReplyQueueStatus;
  createdAt: string;
  updatedAt: string;
  source?: string;
}

interface ReplyQueueReceipt {
  id: string;
  queueItemId: string;
  action: ReplyQueueStatus;
  actor: string;
  note?: string;
  previousReply?: string;
  finalReply?: string;
  createdAt: string;
}

interface ReplyQueueData {
  timestamp: string;
  summary: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    unsafe: number;
    regenerated: number;
    posted: number;
    receipts: number;
  };
  items: ReplyQueueItem[];
  receipts: ReplyQueueReceipt[];
}

type SignalDraftStatus = "pending" | "approved" | "rejected" | "unsafe";
type SignalSafetyDecision = "spotlight" | "watchlist" | "block";

interface SignalDraftItem {
  id: string;
  signalId: string;
  source: "trading-signal";
  platform: "x";
  tokenAddress: string;
  poolAddress: string;
  pair: string;
  outcome: "BUY" | "CAUTION" | "BLOCK" | "AVOID";
  safetyDecision: SignalSafetyDecision;
  safetyScore: number;
  riskScore: number;
  riskFlags: string[];
  thesis: string;
  draftText: string;
  status: SignalDraftStatus;
  createdAt: string;
  updatedAt: string;
  detectedAt: string;
}

interface SignalDraftReceipt {
  id: string;
  draftItemId: string;
  action: Exclude<SignalDraftStatus, "pending">;
  actor: string;
  note?: string;
  previousText?: string;
  finalText: string;
  createdAt: string;
}

interface SignalDraftQueueData {
  timestamp: string;
  summary: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    unsafe: number;
    receipts: number;
  };
  tradingSummary: {
    total: number;
    buy: number;
    caution: number;
    block: number;
    averageSafetyScore: number;
    invalidatedSignals: number;
  };
  safety: {
    maxLossEth: number;
    maxSlippageBps: number;
    maxOpenPositions: number;
    killSwitchEnabled: boolean;
    liveExecutionEnabled: boolean;
  };
  items: SignalDraftItem[];
  receipts: SignalDraftReceipt[];
  mode: "review-first";
  livePostingEnabled: boolean;
}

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
  learning: {
    memory?: Record<string, unknown>;
    report?: {
      updatedAt: string;
      status: "live" | "fallback";
      sampleSize: number;
      promptContext: string;
      weeklyRecommendations: string[];
      adminOnly: {
        topLessons: string[];
        modelStatus: string;
        needsLiveMetrics: boolean;
      };
    };
  };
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

function statusTone(status: ReplyQueueStatus | SignalDraftStatus) {
  switch (status) {
    case "approved":
      return "border-emerald-400/40 bg-emerald-400/10 text-emerald-200";
    case "rejected":
      return "border-orange-400/40 bg-orange-400/10 text-orange-200";
    case "unsafe":
      return "border-red-400/40 bg-red-400/10 text-red-200";
    case "regenerated":
      return "border-purple-400/40 bg-purple-400/10 text-purple-200";
    default:
      return "border-base-blue/40 bg-base-blue/10 text-base-blue-light";
  }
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
  const [queue, setQueue] = useState<ReplyQueueData | null>(null);
  const [signalDrafts, setSignalDrafts] = useState<SignalDraftQueueData | null>(null);
  const [metricsSignature, setMetricsSignature] = useState("");
  const [queueSignature, setQueueSignature] = useState("");
  const [signalDraftSignature, setSignalDraftSignature] = useState("");
  const [livePostSignature, setLivePostSignature] = useState("");
  const [timestamp, setTimestamp] = useState("");
  const [loading, setLoading] = useState(false);
  const [queueLoading, setQueueLoading] = useState(false);
  const [signalDraftLoading, setSignalDraftLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [signalDraftError, setSignalDraftError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [signalNotes, setSignalNotes] = useState<Record<string, string>>({});
  const [signalEdits, setSignalEdits] = useState<Record<string, string>>({});

  const metricsMessage = useMemo(() => {
    if (!timestamp) return "";
    return `devio:admin:/api/admin/social/metrics:${timestamp}`;
  }, [timestamp]);

  const queueMessage = useMemo(() => {
    if (!timestamp) return "";
    return `devio:admin:/api/admin/social/queue:${timestamp}`;
  }, [timestamp]);

  const signalDraftMessage = useMemo(() => {
    if (!timestamp) return "";
    return `devio:admin:/api/admin/social/signal-drafts:${timestamp}`;
  }, [timestamp]);

  const isAdminConnected = address?.toLowerCase() === "0xb39e7b3ff1fa1e18a2235494a0115e84ecef999e";

  const loadMetrics = async (sig = metricsSignature, ts = timestamp) => {
    if (!sig || !ts) {
      setError("Connect Cody/Scott admin wallet and sign the ops message first.");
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

  const loadQueue = async (sig = queueSignature, ts = timestamp) => {
    if (!sig || !ts) {
      setQueueError("Connect Cody/Scott admin wallet and sign the ops message first.");
      return;
    }

    setQueueLoading(true);
    setQueueError(null);
    try {
      const res = await fetch(`/api/admin/social/queue?sig=${encodeURIComponent(sig)}&ts=${encodeURIComponent(ts)}`);
      const data = await res.json();
      if (data.status !== "success") throw new Error(data.message || "Reply queue request failed.");
      setQueue(data.data);
      setEdits((prev) => {
        const next = { ...prev };
        for (const item of data.data.items as ReplyQueueItem[]) {
          if (!next[item.id]) next[item.id] = item.proposedReply;
        }
        return next;
      });
    } catch (err) {
      setQueueError((err as Error).message);
    } finally {
      setQueueLoading(false);
    }
  };

  const loadSignalDrafts = async (sig = signalDraftSignature, ts = timestamp) => {
    if (!sig || !ts) {
      setSignalDraftError("Connect Cody/Scott admin wallet and sign the signal draft message first.");
      return;
    }

    setSignalDraftLoading(true);
    setSignalDraftError(null);
    try {
      const res = await fetch(`/api/admin/social/signal-drafts?sig=${encodeURIComponent(sig)}&ts=${encodeURIComponent(ts)}`);
      const data = await res.json();
      if (data.status !== "success") throw new Error(data.message || "Signal draft request failed.");
      setSignalDrafts(data.data);
      setSignalEdits((prev) => {
        const next = { ...prev };
        for (const item of data.data.items as SignalDraftItem[]) {
          if (!next[item.id]) next[item.id] = item.draftText;
        }
        return next;
      });
    } catch (err) {
      setSignalDraftError((err as Error).message);
    } finally {
      setSignalDraftLoading(false);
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
    const metricsMsg = `devio:admin:/api/admin/social/metrics:${ts}`;
    const queueMsg = `devio:admin:/api/admin/social/queue:${ts}`;
    const signalDraftMsg = `devio:admin:/api/admin/social/signal-drafts:${ts}`;
    const postMsg = `devio:admin:/api/admin/social/queue/post:${ts}`;
    setLoading(true);
    setQueueLoading(true);
    setSignalDraftLoading(true);
    setError(null);
    setQueueError(null);
    setSignalDraftError(null);
    try {
      const sig = await signMessage({ message: metricsMsg });
      const queueSig = await signMessage({ message: queueMsg });
      const signalDraftSig = await signMessage({ message: signalDraftMsg });
      const postSig = await signMessage({ message: postMsg });
      setTimestamp(ts);
      setMetricsSignature(sig);
      setQueueSignature(queueSig);
      setSignalDraftSignature(signalDraftSig);
      setLivePostSignature(postSig);
      await Promise.all([
        loadMetrics(sig, ts),
        loadQueue(queueSig, ts),
        loadSignalDrafts(signalDraftSig, ts),
      ]);
    } catch (err) {
      const message = (err as Error).message || "Signature rejected.";
      setError(message);
      setQueueError(message);
      setSignalDraftError(message);
      setLoading(false);
      setQueueLoading(false);
      setSignalDraftLoading(false);
    }
  };

  const submitQueueAction = async (item: ReplyQueueItem, action: Exclude<ReplyQueueStatus, "pending">) => {
    if (action === "posted") {
      await submitLiveReplyPost(item);
      return;
    }
    if (!queueSignature || !timestamp) {
      setQueueError("Sign the ops message before taking queue actions.");
      return;
    }

    setActionLoading(`${item.id}:${action}`);
    setQueueError(null);
    try {
      const res = await fetch(`/api/admin/social/queue?sig=${encodeURIComponent(queueSignature)}&ts=${encodeURIComponent(timestamp)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          action,
          note: notes[item.id] ?? "",
          proposedReply: edits[item.id] ?? item.proposedReply,
        }),
      });
      const data = await res.json();
      if (data.status !== "success") throw new Error(data.message || "Queue action failed.");
      await loadQueue(queueSignature, timestamp);
    } catch (err) {
      setQueueError((err as Error).message);
    } finally {
      setActionLoading(null);
    }
  };

  const submitLiveReplyPost = async (item: ReplyQueueItem) => {
    if (!livePostSignature || !timestamp) {
      setQueueError("Sign the live post message before posting approved replies.");
      return;
    }

    setActionLoading(`${item.id}:posted`);
    setQueueError(null);
    try {
      const res = await fetch(`/api/admin/social/queue/post?sig=${encodeURIComponent(livePostSignature)}&ts=${encodeURIComponent(timestamp)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          finalReply: edits[item.id] ?? item.proposedReply,
          note: notes[item.id] ?? "",
        }),
      });
      const data = await res.json();
      if (data.status !== "success") throw new Error(data.message || "Live post action failed.");
      await loadQueue(queueSignature, timestamp);
    } catch (err) {
      setQueueError((err as Error).message);
    } finally {
      setActionLoading(null);
    }
  };

  const submitSignalDraftAction = async (item: SignalDraftItem, action: Exclude<SignalDraftStatus, "pending">) => {
    if (!signalDraftSignature || !timestamp) {
      setSignalDraftError("Sign the signal draft message before taking actions.");
      return;
    }

    setActionLoading(`${item.id}:${action}`);
    setSignalDraftError(null);
    try {
      const res = await fetch(`/api/admin/social/signal-drafts?sig=${encodeURIComponent(signalDraftSignature)}&ts=${encodeURIComponent(timestamp)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          action,
          note: signalNotes[item.id] ?? "",
          editedText: signalEdits[item.id] ?? item.draftText,
        }),
      });
      const data = await res.json();
      if (data.status !== "success") throw new Error(data.message || "Signal draft action failed.");
      await loadSignalDrafts(signalDraftSignature, timestamp);
    } catch (err) {
      setSignalDraftError((err as Error).message);
    } finally {
      setActionLoading(null);
    }
  };

  useEffect(() => {
    if (!metricsSignature || !queueSignature || !signalDraftSignature || !timestamp) return;
    const id = setInterval(() => {
      loadMetrics();
      loadQueue();
      loadSignalDrafts();
    }, 60_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metricsSignature, queueSignature, signalDraftSignature, timestamp]);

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
                  Live X listener, reply approval queue, posting cadence, safety rails, watchlist lanes, and latest receipts — wallet-gated for the trusted admin crew.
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
                  disabled={loading || queueLoading || signalDraftLoading || isConnecting}
                  className="rounded-xl bg-gradient-base px-5 py-3 text-sm font-black uppercase tracking-[0.16em] text-white shadow-[0_0_30px_rgba(0,82,255,0.35)] transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading || queueLoading || signalDraftLoading ? "Loading…" : address ? "Sign & Load Ops" : "Connect Wallet"}
                </button>
                {metricsMessage && <p className="max-w-md break-all font-mono text-[11px] text-white/35">{metricsMessage}</p>}
                {queueMessage && <p className="max-w-md break-all font-mono text-[11px] text-white/25">{queueMessage}</p>}
                {signalDraftMessage && <p className="max-w-md break-all font-mono text-[11px] text-white/25">{signalDraftMessage}</p>}
              </div>
            </div>
          </div>

          {(error || queueError || signalDraftError) && (
            <div className="mt-6 rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-200">
              {error || queueError || signalDraftError}
            </div>
          )}

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard label="Posts 24h" value={metrics?.posting.posts24h ?? "—"} detail={`${metrics?.posting.posts7d ?? "—"} in 7d`} hot />
            <MetricCard label="Queue Pending" value={queue?.summary.pending ?? "—"} detail={`${queue?.summary.receipts ?? "—"} review receipts`} hot />
            <MetricCard label="Signal Drafts" value={signalDrafts?.summary.pending ?? "—"} detail={`${signalDrafts?.summary.receipts ?? "—"} signal receipts`} hot />
            <MetricCard label="Poll Cadence" value={metrics ? `${metrics.social.pollIntervalMinutes}m` : "—"} detail={metrics?.social.account ?? "@D0xedDevi0"} />
          </div>

          <div className="mt-6 rounded-3xl border border-base-blue/20 bg-[radial-gradient(circle_at_top_right,rgba(0,82,255,0.16),transparent_38%),rgba(255,255,255,0.035)] p-5">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-2xl font-black text-white">Human-in-the-loop Reply Queue</h2>
                <p className="mt-1 text-sm text-white/45">Review mention text, risk flags, confidence, and proposed reply before automation escalates. Live posting stays locked unless X write credentials and APPROVE EXECUTION are configured server-side.</p>
              </div>
              <button
                onClick={() => loadQueue()}
                disabled={queueLoading || !queueSignature}
                className="rounded-xl border border-base-blue/35 bg-base-blue/10 px-4 py-2 text-xs font-black uppercase tracking-[0.16em] text-base-blue-light transition hover:bg-base-blue/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {queueLoading ? "Refreshing…" : "Refresh Queue"}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <MetricCard label="Pending" value={queue?.summary.pending ?? "—"} />
              <MetricCard label="Approved" value={queue?.summary.approved ?? "—"} />
              <MetricCard label="Rejected" value={queue?.summary.rejected ?? "—"} />
              <MetricCard label="Unsafe" value={queue?.summary.unsafe ?? "—"} />
              <MetricCard label="Regenerated" value={queue?.summary.regenerated ?? "—"} />
            </div>
            <div className="mt-5 space-y-4">
              {(queue?.items ?? []).length === 0 && <p className="text-sm text-white/40">No reply queue items loaded yet.</p>}
              {queue?.items.map((item) => (
                <div key={item.id} className="rounded-2xl border border-white/10 bg-black/30 p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                        <span className={cx("rounded-full border px-2 py-1 font-bold uppercase tracking-[0.14em]", statusTone(item.status))}>{item.status}</span>
                        <span className="rounded-full bg-white/10 px-2 py-1 text-white/65">{item.styleTag}</span>
                        <span className="text-white/35">confidence {Math.round(item.confidence * 100)}%</span>
                        <span className="font-mono text-white/30">mention {shortId(item.mentionId)}</span>
                        <span className="text-white/30">{formatDate(item.updatedAt)}</span>
                      </div>
                      <p className="text-sm font-bold text-white/80">@{item.mentionAuthor.replace(/^@/, "")}</p>
                      <p className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm leading-6 text-white/70">{item.mentionText}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {item.riskFlags.length === 0 && <span className="rounded-full bg-emerald-400/10 px-2 py-1 text-xs text-emerald-200">no risk flags</span>}
                        {item.riskFlags.map((flag) => (
                          <span key={flag} className="rounded-full border border-orange-400/20 bg-orange-400/10 px-2 py-1 text-xs text-orange-100">{flag}</span>
                        ))}
                      </div>
                    </div>
                    <div className="w-full lg:w-[28rem]">
                      <label className="text-xs font-black uppercase tracking-[0.18em] text-white/35">Proposed reply</label>
                      <textarea
                        value={edits[item.id] ?? item.proposedReply}
                        onChange={(event) => setEdits((prev) => ({ ...prev, [item.id]: event.target.value }))}
                        className="mt-2 min-h-32 w-full rounded-xl border border-base-blue/20 bg-black/45 p-3 text-sm leading-6 text-white outline-none transition focus:border-base-blue/60"
                      />
                      <input
                        value={notes[item.id] ?? ""}
                        onChange={(event) => setNotes((prev) => ({ ...prev, [item.id]: event.target.value }))}
                        placeholder="Optional admin note for receipt / prompt tuning"
                        className="mt-2 w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white outline-none transition placeholder:text-white/25 focus:border-base-blue/50"
                      />
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        {([
                          ["approved", "Approve"],
                          ["posted", "Post Live"],
                          ["regenerated", "Regenerate"],
                          ["rejected", "Reject"],
                          ["unsafe", "Mark Unsafe"],
                        ] as const).map(([action, label]) => (
                          <button
                            key={action}
                            onClick={() => submitQueueAction(item, action)}
                            disabled={Boolean(actionLoading) || !queueSignature}
                            className={cx(
                              "rounded-xl px-3 py-2 text-xs font-black uppercase tracking-[0.12em] transition disabled:cursor-not-allowed disabled:opacity-50",
                              action === "approved" && "bg-emerald-500/90 text-white hover:bg-emerald-400",
                              action === "posted" && "bg-base-blue/90 text-white hover:bg-base-blue-light",
                              action === "regenerated" && "bg-purple-500/80 text-white hover:bg-purple-400",
                              action === "rejected" && "bg-orange-500/80 text-white hover:bg-orange-400",
                              action === "unsafe" && "bg-red-500/80 text-white hover:bg-red-400",
                            )}
                          >
                            {actionLoading === `${item.id}:${action}` ? "Saving…" : label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 rounded-3xl border border-base-blue/20 bg-[radial-gradient(circle_at_top_left,rgba(0,82,255,0.18),transparent_38%),rgba(255,255,255,0.035)] p-5">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-2xl font-black text-white">Signal-to-Post Draft Queue</h2>
                <p className="mt-1 text-sm text-white/45">Paper trading signals become editable X drafts only after wallet-gated review. No live posting from this panel.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className={cx(
                  "rounded-full border px-3 py-1 text-xs font-black uppercase tracking-[0.16em]",
                  signalDrafts?.livePostingEnabled ? "border-red-400/40 bg-red-400/10 text-red-200" : "border-emerald-400/40 bg-emerald-400/10 text-emerald-200",
                )}>
                  {signalDrafts?.livePostingEnabled ? "live posting enabled" : "review-first / no auto-post"}
                </span>
                <button
                  onClick={() => loadSignalDrafts()}
                  disabled={signalDraftLoading || !signalDraftSignature}
                  className="rounded-xl border border-base-blue/35 bg-base-blue/10 px-4 py-2 text-xs font-black uppercase tracking-[0.16em] text-base-blue-light transition hover:bg-base-blue/20 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {signalDraftLoading ? "Refreshing…" : "Refresh Signals"}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <MetricCard label="Pending" value={signalDrafts?.summary.pending ?? "—"} />
              <MetricCard label="Approved" value={signalDrafts?.summary.approved ?? "—"} />
              <MetricCard label="Rejected" value={signalDrafts?.summary.rejected ?? "—"} />
              <MetricCard label="Unsafe" value={signalDrafts?.summary.unsafe ?? "—"} />
              <MetricCard label="Avg Safety" value={signalDrafts ? `${signalDrafts.tradingSummary.averageSafetyScore}/100` : "—"} />
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 text-xs md:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-black/25 p-3 text-white/55">Signals: <span className="font-black text-white">{signalDrafts?.tradingSummary.total ?? "—"}</span></div>
              <div className="rounded-2xl border border-white/10 bg-black/25 p-3 text-white/55">Buy/Caution/Block: <span className="font-black text-white">{signalDrafts ? `${signalDrafts.tradingSummary.buy}/${signalDrafts.tradingSummary.caution}/${signalDrafts.tradingSummary.block}` : "—"}</span></div>
              <div className="rounded-2xl border border-white/10 bg-black/25 p-3 text-white/55">Max loss: <span className="font-black text-white">{signalDrafts ? `${signalDrafts.safety.maxLossEth} ETH` : "—"}</span></div>
              <div className="rounded-2xl border border-white/10 bg-black/25 p-3 text-white/55">Live execution: <span className="font-black text-white">{signalDrafts?.safety.liveExecutionEnabled ? "enabled" : "disabled"}</span></div>
            </div>
            <div className="mt-5 space-y-4">
              {(signalDrafts?.items ?? []).length === 0 && <p className="text-sm text-white/40">No signal drafts loaded yet. Add paper signals, then refresh.</p>}
              {signalDrafts?.items.map((item) => (
                <div key={item.id} className="rounded-2xl border border-white/10 bg-black/30 p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                        <span className={cx("rounded-full border px-2 py-1 font-bold uppercase tracking-[0.14em]", statusTone(item.status))}>{item.status}</span>
                        <span className="rounded-full bg-white/10 px-2 py-1 text-white/65">{item.safetyDecision}</span>
                        <span className="rounded-full bg-base-blue/10 px-2 py-1 text-base-blue-light">{item.outcome}</span>
                        <span className="text-white/35">safety {item.safetyScore}/100</span>
                        <span className="text-white/35">risk {item.riskScore}/100</span>
                        <span className="font-mono text-white/30">signal {shortId(item.signalId)}</span>
                        <span className="text-white/30">{formatDate(item.updatedAt)}</span>
                      </div>
                      <p className="text-sm font-bold text-white/80">{item.pair} · {shortId(item.tokenAddress)} · pool {shortId(item.poolAddress)}</p>
                      <p className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm leading-6 text-white/70">{item.thesis}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {item.riskFlags.length === 0 && <span className="rounded-full bg-emerald-400/10 px-2 py-1 text-xs text-emerald-200">no risk flags</span>}
                        {item.riskFlags.map((flag) => (
                          <span key={flag} className="rounded-full border border-orange-400/20 bg-orange-400/10 px-2 py-1 text-xs text-orange-100">{flag}</span>
                        ))}
                      </div>
                    </div>
                    <div className="w-full lg:w-[28rem]">
                      <label className="text-xs font-black uppercase tracking-[0.18em] text-white/35">Draft X post</label>
                      <textarea
                        value={signalEdits[item.id] ?? item.draftText}
                        onChange={(event) => setSignalEdits((prev) => ({ ...prev, [item.id]: event.target.value }))}
                        className="mt-2 min-h-32 w-full rounded-xl border border-base-blue/20 bg-black/45 p-3 text-sm leading-6 text-white outline-none transition focus:border-base-blue/60"
                      />
                      <div className="mt-1 text-right text-[11px] text-white/35">{(signalEdits[item.id] ?? item.draftText).length}/280</div>
                      <input
                        value={signalNotes[item.id] ?? ""}
                        onChange={(event) => setSignalNotes((prev) => ({ ...prev, [item.id]: event.target.value }))}
                        placeholder="Optional admin note for signal receipt"
                        className="mt-2 w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white outline-none transition placeholder:text-white/25 focus:border-base-blue/50"
                      />
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        {([
                          ["approved", "Approve Draft"],
                          ["rejected", "Reject"],
                          ["unsafe", "Mark Unsafe"],
                        ] as const).map(([action, label]) => (
                          <button
                            key={action}
                            onClick={() => submitSignalDraftAction(item, action)}
                            disabled={Boolean(actionLoading) || !signalDraftSignature}
                            className={cx(
                              "rounded-xl px-3 py-2 text-xs font-black uppercase tracking-[0.12em] transition disabled:cursor-not-allowed disabled:opacity-50",
                              action === "approved" && "bg-emerald-500/90 text-white hover:bg-emerald-400",
                              action === "rejected" && "bg-orange-500/80 text-white hover:bg-orange-400",
                              action === "unsafe" && "bg-red-500/80 text-white hover:bg-red-400",
                            )}
                          >
                            {actionLoading === `${item.id}:${action}` ? "Saving…" : label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 rounded-3xl border border-base-blue/20 bg-[radial-gradient(circle_at_bottom_left,rgba(0,82,255,0.14),transparent_36%),rgba(255,255,255,0.035)] p-5">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-2xl font-black text-white">Weekly Self-Improvement Loop</h2>
                <p className="mt-1 text-sm text-white/45">Receipt-fed recommendations for the next social cycle — admin-only so public copy stays human, not mechanical.</p>
              </div>
              <span className={cx(
                "rounded-full border px-3 py-1 text-xs font-black uppercase tracking-[0.16em]",
                metrics?.learning.report?.status === "live" ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200" : "border-orange-400/40 bg-orange-400/10 text-orange-200",
              )}>
                {metrics?.learning.report?.status ?? "syncing"}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.2fr_0.8fr]">
              <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
                <p className="mb-3 text-xs font-black uppercase tracking-[0.18em] text-white/35">Weekly recommendations</p>
                <div className="space-y-2">
                  {(metrics?.learning.report?.weeklyRecommendations ?? ["Sign and load ops metrics to view learning recommendations."]).map((item) => (
                    <div key={item} className="rounded-xl border border-base-blue/10 bg-base-blue/[0.06] p-3 text-sm leading-6 text-white/70">{item}</div>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
                <p className="mb-3 text-xs font-black uppercase tracking-[0.18em] text-white/35">Admin lessons</p>
                <div className="mb-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-white/[0.04] p-3">
                    <p className="text-white/35">Samples</p>
                    <p className="text-lg font-black text-white">{metrics?.learning.report?.sampleSize ?? "—"}</p>
                  </div>
                  <div className="rounded-xl bg-white/[0.04] p-3">
                    <p className="text-white/35">Model</p>
                    <p className="truncate text-sm font-black text-white">{metrics?.learning.report?.adminOnly.modelStatus ?? "—"}</p>
                  </div>
                </div>
                <ul className="space-y-2 text-sm text-white/60">
                  {(metrics?.learning.report?.adminOnly.topLessons ?? []).map((lesson) => (
                    <li key={lesson} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">{lesson}</li>
                  ))}
                </ul>
                {metrics?.learning.report?.adminOnly.needsLiveMetrics && <p className="mt-3 text-xs text-orange-200/70">Live metrics sync is still fallback-only; keep dry-run safe until X read credentials are verified.</p>}
              </div>
            </div>
            {metrics?.learning.report?.promptContext && <p className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-3 text-xs leading-5 text-white/40">{metrics.learning.report.promptContext}</p>}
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
              <h2 className="mb-4 text-xl font-black text-white">Review Receipts</h2>
              <div className="space-y-3">
                {((queue?.receipts ?? []).length === 0 && (signalDrafts?.receipts ?? []).length === 0) && <p className="text-sm text-white/40">No review receipts loaded yet.</p>}
                {signalDrafts?.receipts.map((receipt) => (
                  <div key={receipt.id} className="rounded-2xl border border-base-blue/10 bg-black/25 p-4">
                    <div className="mb-2 flex flex-wrap gap-2 text-xs text-white/35">
                      <span className={cx("rounded-full border px-2 py-1 font-bold uppercase", statusTone(receipt.action))}>{receipt.action}</span>
                      <span className="rounded-full bg-base-blue/10 px-2 py-1 text-base-blue-light">signal draft</span>
                      <span>{formatDate(receipt.createdAt)}</span>
                      <span className="font-mono">item {shortId(receipt.draftItemId)}</span>
                    </div>
                    {receipt.note && <p className="text-sm text-white/55">{receipt.note}</p>}
                    <p className="mt-2 text-sm leading-6 text-white/70">{receipt.finalText}</p>
                  </div>
                ))}
                {queue?.receipts.map((receipt) => (
                  <div key={receipt.id} className="rounded-2xl border border-white/10 bg-black/25 p-4">
                    <div className="mb-2 flex flex-wrap gap-2 text-xs text-white/35">
                      <span className={cx("rounded-full border px-2 py-1 font-bold uppercase", statusTone(receipt.action))}>{receipt.action}</span>
                      <span className="rounded-full bg-white/10 px-2 py-1 text-white/60">reply queue</span>
                      <span>{formatDate(receipt.createdAt)}</span>
                      <span className="font-mono">item {shortId(receipt.queueItemId)}</span>
                    </div>
                    {receipt.note && <p className="text-sm text-white/55">{receipt.note}</p>}
                    {receipt.finalReply && <p className="mt-2 text-sm leading-6 text-white/70">{receipt.finalReply}</p>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </PageContainer>
  );
}
