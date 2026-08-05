"use client";

import { useEffect, useMemo, useState } from "react";
import { cx } from "@/app/lib/cx";
import {
  DevioAction,
  DevioEyebrow,
  DevioLiveGuardrailBanner,
  DevioMetricCard,
  DevioPanel,
  DevioSectionHeader,
  DevioStatusPill,
} from "@/app/components/DevioPrimitives";
import PageContainer from "@/app/components/PageContainer";
import { useWallet } from "@/app/components/WalletProvider";

type ReplyQueueStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "regenerated"
  | "unsafe"
  | "posted";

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
  reviewReason?: string;
  context?: string;
  actionPosture?: {
    canPostLive: boolean;
    label: string;
    reasons: string[];
  };
  globalAlpha?: {
    recommendedAction: "quote" | "repost" | "review" | "skip";
    source: string;
    confidenceLabel: string;
    reason: string;
  } | null;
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

interface ReplyQueueReceiptLedgerItem {
  id: string;
  queueItemId: string;
  action: ReplyQueueStatus;
  actorLabel: string;
  hasNote: boolean;
  hasReplyDiff: boolean;
  createdAt: string;
  finalReplyPreview?: string;
}

interface ReplyQueueReceiptLedger {
  summary: {
    total: number;
    approved: number;
    rejected: number;
    regenerated: number;
    unsafe: number;
    posted: number;
  };
  items: ReplyQueueReceiptLedgerItem[];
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
  receiptLedger?: ReplyQueueReceiptLedger;
  globalAlphaSummary?: {
    total: number;
    pending: number;
    approved: number;
    recommendedQuote: number;
    recommendedRepost: number;
    recommendedReview: number;
    latestQueuedAt?: string;
    topConfidence: number;
  };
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

interface VisualPlan {
  shouldGenerate: boolean;
  mode: string;
  reason?: string;
  prompt?: string;
  aspectRatio?: string;
  platform?: string;
  postedAt?: string;
  tweetId?: string;
  text?: string;
}

interface VisualPreviewResult {
  id: string;
  mode: "preview-only";
  input: {
    text: string;
    style: string;
    topic: string;
    platform: string;
  };
  gates: {
    visualEngineEnabled: boolean;
    falApiKeyConfigured: boolean;
    socialDryRun: boolean;
    livePostingApproved: boolean;
  };
  visualPlan: VisualPlan;
  providerCallAllowed: false;
  livePostAllowed: false;
  createdAt: string;
}

interface VisualPreviewReceipt {
  id: string;
  previewId: string;
  action: "previewed";
  actor: string;
  note?: string;
  visualPlan: VisualPlan;
  providerCallAllowed: false;
  livePostAllowed: false;
  createdAt: string;
}

interface VisualPreviewData {
  timestamp?: string;
  mode: "preview-only";
  providerCallsEnabled: false;
  livePostingEnabled: false;
  preview?: VisualPreviewResult;
  receipt?: VisualPreviewReceipt;
  receipts: VisualPreviewReceipt[];
}

interface AutonomyReceiptPreview {
  kind: "autonomy_decision_receipt";
  generatedAt: string;
  source: string;
  summary: {
    status?: string;
    planStatus?: string;
    autonomyTier?: string;
    sleepWakeState?: string;
    dailyGoalCount: number;
    weeklyGoalCount: number;
    recommendedActionCount: number;
  };
  review: {
    status: string;
    operator?: string;
    note?: string;
  };
  sideEffects: {
    livePostExecuted: boolean;
    tradeExecuted: boolean;
    providerCallExecuted: boolean;
  };
  safetyGates: string[];
  recommendedActions: string[];
  constraints: string[];
}

interface LiveWindowReceiptPreview {
  kind: "social_live_window_receipt";
  event: "started" | "bounded_runtime_reached" | "stopped" | "unknown";
  generatedAt: string;
  source: string;
  mode: "dry-run" | "live" | "listener-only" | "unknown";
  window: {
    startedAt: string | null;
    maxRuntimeMinutes: number | null;
    selfStopConfigured: boolean;
  };
  sideEffects: {
    livePostingEnabled: boolean;
    safeOnlyReplies: boolean;
    backlogRepliesEnabled: boolean;
    visualEngineEnabled: boolean;
  };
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
      visualPlan?: VisualPlan | null;
    }>;
  };
  visual?: {
    totalPlanned: number;
    generateReady: number;
    byMode: Record<string, number>;
    latest: VisualPlan[];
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
    lanes: Record<
      string,
      { label: string; priority: string; handles: string[]; topics: string[] }
    >;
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
  observability?: {
    metricsSync: {
      lastSyncedAt: string | null;
      syncedLivePosts: number;
      pendingLivePosts: number;
      dryRunSyncedPosts: number;
      learningStatus: "live" | "fallback" | "unknown";
      learningSampleSize: number;
    };
    feedbackLoop: {
      status: "learning-live" | "collecting-metrics" | "needs-live-metrics";
      actionLabel: string;
      promptContext: string;
      leanStyles: string[];
      leanTopics: string[];
      reduceTopics: string[];
      avoidTopics: string[];
      weeklyRecommendations: string[];
    };
    abTesting: {
      total: number;
      recorded: number;
      pending: number;
      latestRecordedAt: string | null;
      byVariant: Record<string, number>;
      pendingTestIds: string[];
    };
    latestSyncedPosts: Array<{
      tweetId?: string;
      text?: string;
      style?: string;
      platform?: string;
      postedAt?: string;
      metricsSyncedAt?: string;
      engagementScore: number;
      metrics: {
        impressions?: number;
        likes?: number;
        shares?: number;
        replies?: number;
      };
      abTest?: {
        testId?: string;
        variantId?: string;
        variant?: string;
        resultRecorded: boolean;
        resultRecordedAt?: string;
      };
    }>;
  };
  autonomy?: {
    receipts: {
      total: number;
      pendingReview: number;
      latest: AutonomyReceiptPreview | null;
    };
    safety: {
      reviewFirst: boolean;
      livePostExecuted: boolean;
      tradeExecuted: boolean;
      providerCallExecuted: boolean;
    };
  };
  liveWindow?: {
    receipts: {
      total: number;
      started: number;
      selfStopped: number;
      latest: LiveWindowReceiptPreview | null;
    };
    recap: {
      mode: "dry-run" | "live" | "listener-only" | "unknown";
      livePosts24h: number;
      blocked24h: number;
      latestLivePost: {
        tweetId?: string;
        text?: string;
        style?: string;
        platform?: string;
        dryRun?: boolean;
        postedAt?: string;
        visualPlan?: VisualPlan | null;
      } | null;
      safeOnlyReplies: boolean;
      backlogRepliesEnabled: boolean;
      visualEngineEnabled: boolean;
      selfStopConfigured: boolean;
      maxRuntimeMinutes: number | null;
    };
    card: {
      state: "idle" | "active" | "self-stopped" | "missing-self-stop";
      statusLabel: string;
      tone: "muted" | "live" | "safe" | "warning";
      mode: "dry-run" | "live" | "listener-only" | "unknown";
      startedAt: string | null;
      endsAt: string | null;
      elapsedMinutes: number | null;
      remainingMinutes: number | null;
      progressPercent: number;
      livePosts24h: number;
      blocked24h: number;
      selfStopConfigured: boolean;
      safeOnlyReplies: boolean;
      backlogRepliesEnabled: boolean;
      visualEngineEnabled: boolean;
    };
  };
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

function fallbackReplyActionPosture(item: ReplyQueueItem) {
  if (
    item.reviewReason === "media_requires_visual_analysis" ||
    item.riskFlags.includes("media_requires_visual_analysis")
  ) {
    return {
      canPostLive: false,
      label: "Media grounding required",
      reasons: ["media_requires_visual_analysis"],
    };
  }
  if (
    item.reviewReason === "link_analysis_required" ||
    item.riskFlags.includes("link_analysis_required")
  ) {
    return {
      canPostLive: false,
      label: "Link analysis required",
      reasons: ["link_analysis_required"],
    };
  }
  if (item.status !== "approved") {
    return {
      canPostLive: false,
      label: "Approval required",
      reasons: ["pending_review"],
    };
  }
  return {
    canPostLive: true,
    label: "Approved for live-post gate",
    reasons: [],
  };
}

function visualModeTone(mode?: string) {
  switch (mode) {
    case "generate":
      return "border-purple-400/40 bg-purple-400/10 text-purple-100";
    case "dry-run":
      return "border-base-blue/40 bg-base-blue/10 text-base-blue-light";
    case "disabled":
      return "border-white/15 bg-white/[0.04] text-white/55";
    default:
      return "border-white/10 bg-white/[0.03] text-white/45";
  }
}

function liveWindowTone(tone?: "muted" | "live" | "safe" | "warning") {
  switch (tone) {
    case "live":
      return "border-base-blue/45 bg-base-blue/10 text-base-blue-light";
    case "safe":
      return "border-emerald-400/40 bg-emerald-400/10 text-emerald-200";
    case "warning":
      return "border-orange-400/45 bg-orange-400/10 text-orange-200";
    default:
      return "border-white/15 bg-white/[0.04] text-white/55";
  }
}

function compactPrompt(value?: string, maxLength = 220) {
  if (!value) return "—";
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength - 1)}…`;
}

export default function OpsDashboardPage() {
  const { address, connect, isConnecting, signMessage } = useWallet();
  const [metrics, setMetrics] = useState<SocialMetrics | null>(null);
  const [queue, setQueue] = useState<ReplyQueueData | null>(null);
  const [signalDrafts, setSignalDrafts] = useState<SignalDraftQueueData | null>(
    null,
  );
  const [metricsSignature, setMetricsSignature] = useState("");
  const [queueSignature, setQueueSignature] = useState("");
  const [signalDraftSignature, setSignalDraftSignature] = useState("");
  const [visualPreviewSignature, setVisualPreviewSignature] = useState("");
  const [livePostSignature, setLivePostSignature] = useState("");
  const [timestamp, setTimestamp] = useState("");
  const [loading, setLoading] = useState(false);
  const [queueLoading, setQueueLoading] = useState(false);
  const [signalDraftLoading, setSignalDraftLoading] = useState(false);
  const [visualPreviewLoading, setVisualPreviewLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [signalDraftError, setSignalDraftError] = useState<string | null>(null);
  const [visualPreviewError, setVisualPreviewError] = useState<string | null>(
    null,
  );
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [signalNotes, setSignalNotes] = useState<Record<string, string>>({});
  const [signalEdits, setSignalEdits] = useState<Record<string, string>>({});
  const [visualPreview, setVisualPreview] = useState<VisualPreviewData | null>(
    null,
  );
  const [visualPreviewForm, setVisualPreviewForm] = useState({
    text: "",
    style: "cinematic alpha",
    topic: "Base x402 agents",
    platform: "twitter",
    note: "",
  });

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

  const visualPreviewMessage = useMemo(() => {
    if (!timestamp) return "";
    return `devio:admin:/api/admin/social/visual-preview:${timestamp}`;
  }, [timestamp]);

  const isAdminConnected =
    address?.toLowerCase() === "0xb39e7b3ff1fa1e18a2235494a0115e84ecef999e";

  const loadMetrics = async (sig = metricsSignature, ts = timestamp) => {
    if (!sig || !ts) {
      setError(
        "Connect Cody/Scott admin wallet and sign the ops message first.",
      );
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/social/metrics?sig=${encodeURIComponent(sig)}&ts=${encodeURIComponent(ts)}`,
      );
      const data = await res.json();
      if (data.status !== "success")
        throw new Error(data.message || "Metrics request failed.");
      setMetrics(data.data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const loadQueue = async (sig = queueSignature, ts = timestamp) => {
    if (!sig || !ts) {
      setQueueError(
        "Connect Cody/Scott admin wallet and sign the ops message first.",
      );
      return;
    }

    setQueueLoading(true);
    setQueueError(null);
    try {
      const res = await fetch(
        `/api/admin/social/queue?sig=${encodeURIComponent(sig)}&ts=${encodeURIComponent(ts)}`,
      );
      const data = await res.json();
      if (data.status !== "success")
        throw new Error(data.message || "Reply queue request failed.");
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

  const loadSignalDrafts = async (
    sig = signalDraftSignature,
    ts = timestamp,
  ) => {
    if (!sig || !ts) {
      setSignalDraftError(
        "Connect Cody/Scott admin wallet and sign the signal draft message first.",
      );
      return;
    }

    setSignalDraftLoading(true);
    setSignalDraftError(null);
    try {
      const res = await fetch(
        `/api/admin/social/signal-drafts?sig=${encodeURIComponent(sig)}&ts=${encodeURIComponent(ts)}`,
      );
      const data = await res.json();
      if (data.status !== "success")
        throw new Error(data.message || "Signal draft request failed.");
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

  const loadVisualPreviewReceipts = async (
    sig = visualPreviewSignature,
    ts = timestamp,
  ) => {
    if (!sig || !ts) {
      setVisualPreviewError(
        "Connect Cody/Scott admin wallet and sign the visual preview message first.",
      );
      return;
    }

    setVisualPreviewLoading(true);
    setVisualPreviewError(null);
    try {
      const res = await fetch(
        `/api/admin/social/visual-preview?sig=${encodeURIComponent(sig)}&ts=${encodeURIComponent(ts)}`,
      );
      const data = await res.json();
      if (data.status !== "success")
        throw new Error(data.message || "Visual preview request failed.");
      setVisualPreview(data.data);
    } catch (err) {
      setVisualPreviewError((err as Error).message);
    } finally {
      setVisualPreviewLoading(false);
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
    const visualPreviewMsg = `devio:admin:/api/admin/social/visual-preview:${ts}`;
    const postMsg = `devio:admin:/api/admin/social/queue/post:${ts}`;
    setLoading(true);
    setQueueLoading(true);
    setSignalDraftLoading(true);
    setVisualPreviewLoading(true);
    setError(null);
    setQueueError(null);
    setSignalDraftError(null);
    setVisualPreviewError(null);
    try {
      const sig = await signMessage(metricsMsg);
      const queueSig = await signMessage(queueMsg);
      const signalDraftSig = await signMessage(signalDraftMsg);
      const visualPreviewSig = await signMessage(visualPreviewMsg);
      const postSig = await signMessage(postMsg);
      setTimestamp(ts);
      setMetricsSignature(sig);
      setQueueSignature(queueSig);
      setSignalDraftSignature(signalDraftSig);
      setVisualPreviewSignature(visualPreviewSig);
      setLivePostSignature(postSig);
      await Promise.all([
        loadMetrics(sig, ts),
        loadQueue(queueSig, ts),
        loadSignalDrafts(signalDraftSig, ts),
        loadVisualPreviewReceipts(visualPreviewSig, ts),
      ]);
    } catch (err) {
      const message = (err as Error).message || "Signature rejected.";
      setError(message);
      setQueueError(message);
      setSignalDraftError(message);
      setVisualPreviewError(message);
      setLoading(false);
      setQueueLoading(false);
      setSignalDraftLoading(false);
      setVisualPreviewLoading(false);
    }
  };

  const submitQueueAction = async (
    item: ReplyQueueItem,
    action: Exclude<ReplyQueueStatus, "pending">,
  ) => {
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
      const res = await fetch(
        `/api/admin/social/queue?sig=${encodeURIComponent(queueSignature)}&ts=${encodeURIComponent(timestamp)}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            id: item.id,
            action,
            note: notes[item.id] ?? "",
            proposedReply: edits[item.id] ?? item.proposedReply,
          }),
        },
      );
      const data = await res.json();
      if (data.status !== "success")
        throw new Error(data.message || "Queue action failed.");
      await loadQueue(queueSignature, timestamp);
    } catch (err) {
      setQueueError((err as Error).message);
    } finally {
      setActionLoading(null);
    }
  };

  const submitLiveReplyPost = async (item: ReplyQueueItem) => {
    if (!livePostSignature || !timestamp) {
      setQueueError(
        "Sign the live post message before posting approved replies.",
      );
      return;
    }

    setActionLoading(`${item.id}:posted`);
    setQueueError(null);
    try {
      const res = await fetch(
        `/api/admin/social/queue/post?sig=${encodeURIComponent(livePostSignature)}&ts=${encodeURIComponent(timestamp)}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            id: item.id,
            finalReply: edits[item.id] ?? item.proposedReply,
            note: notes[item.id] ?? "",
          }),
        },
      );
      const data = await res.json();
      if (data.status !== "success")
        throw new Error(data.message || "Live post action failed.");
      await loadQueue(queueSignature, timestamp);
    } catch (err) {
      setQueueError((err as Error).message);
    } finally {
      setActionLoading(null);
    }
  };

  const submitSignalDraftAction = async (
    item: SignalDraftItem,
    action: Exclude<SignalDraftStatus, "pending">,
  ) => {
    if (!signalDraftSignature || !timestamp) {
      setSignalDraftError(
        "Sign the signal draft message before taking actions.",
      );
      return;
    }

    setActionLoading(`${item.id}:${action}`);
    setSignalDraftError(null);
    try {
      const res = await fetch(
        `/api/admin/social/signal-drafts?sig=${encodeURIComponent(signalDraftSignature)}&ts=${encodeURIComponent(timestamp)}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            id: item.id,
            action,
            note: signalNotes[item.id] ?? "",
            editedText: signalEdits[item.id] ?? item.draftText,
          }),
        },
      );
      const data = await res.json();
      if (data.status !== "success")
        throw new Error(data.message || "Signal draft action failed.");
      await loadSignalDrafts(signalDraftSignature, timestamp);
    } catch (err) {
      setSignalDraftError((err as Error).message);
    } finally {
      setActionLoading(null);
    }
  };

  const submitVisualPreview = async () => {
    if (!visualPreviewSignature || !timestamp) {
      setVisualPreviewError(
        "Sign the visual preview message before previewing.",
      );
      return;
    }

    setVisualPreviewLoading(true);
    setVisualPreviewError(null);
    try {
      const res = await fetch(
        `/api/admin/social/visual-preview?sig=${encodeURIComponent(visualPreviewSignature)}&ts=${encodeURIComponent(timestamp)}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(visualPreviewForm),
        },
      );
      const data = await res.json();
      if (data.status !== "success")
        throw new Error(data.message || "Visual preview failed.");
      setVisualPreview(data.data);
    } catch (err) {
      setVisualPreviewError((err as Error).message);
    } finally {
      setVisualPreviewLoading(false);
    }
  };

  useEffect(() => {
    if (
      !metricsSignature ||
      !queueSignature ||
      !signalDraftSignature ||
      !visualPreviewSignature ||
      !timestamp
    )
      return;
    const id = setInterval(() => {
      loadMetrics();
      loadQueue();
      loadSignalDrafts();
      loadVisualPreviewReceipts();
    }, 60_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    metricsSignature,
    queueSignature,
    signalDraftSignature,
    visualPreviewSignature,
    timestamp,
  ]);

  return (
    <PageContainer activePage="admin">
      <section className="min-h-screen px-4 pb-16 pt-28">
        <div className="mx-auto max-w-7xl">
          <DevioPanel tone="hot" className="p-8">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <DevioEyebrow className="mb-4">
                  🟦 Cody / Scott Private Ops
                </DevioEyebrow>
                <DevioSectionHeader
                  title="Devio Social Command Center"
                  copy="Live X listener, reply approval queue, posting cadence, safety rails, watchlist lanes, and latest receipts — wallet-gated for the trusted admin crew."
                />
              </div>
              <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-black/35 p-4 backdrop-blur">
                <div className="flex flex-wrap gap-2">
                  <DevioStatusPill
                    active={Boolean(metrics?.social.listenerEnabled)}
                    label="listener"
                  />
                  <DevioStatusPill
                    active={!metrics?.social.dryRun}
                    label={metrics?.social.dryRun ? "dry run" : "live"}
                    tone={metrics?.social.dryRun ? "orange" : "green"}
                  />
                  <DevioStatusPill
                    active={Boolean(isAdminConnected)}
                    label="admin wallet"
                  />
                </div>
                <DevioAction
                  onClick={signAndLoad}
                  disabled={
                    loading ||
                    queueLoading ||
                    signalDraftLoading ||
                    visualPreviewLoading ||
                    isConnecting
                  }
                >
                  {loading ||
                  queueLoading ||
                  signalDraftLoading ||
                  visualPreviewLoading
                    ? "Loading…"
                    : address
                      ? "Sign & Load Ops"
                      : "Connect Wallet"}
                </DevioAction>
                {metricsMessage && (
                  <p className="max-w-md break-all font-terminal text-[11px] text-white/35">
                    {metricsMessage}
                  </p>
                )}
                {queueMessage && (
                  <p className="max-w-md break-all font-terminal text-[11px] text-white/25">
                    {queueMessage}
                  </p>
                )}
                {signalDraftMessage && (
                  <p className="max-w-md break-all font-terminal text-[11px] text-white/25">
                    {signalDraftMessage}
                  </p>
                )}
                {visualPreviewMessage && (
                  <p className="max-w-md break-all font-terminal text-[11px] text-white/25">
                    {visualPreviewMessage}
                  </p>
                )}
              </div>
            </div>
          </DevioPanel>

          <DevioLiveGuardrailBanner
            dryRun={metrics?.social.dryRun ?? true}
            liveEnabled={signalDrafts?.livePostingEnabled ?? false}
            className="mt-6"
          />

          {(error || queueError || signalDraftError || visualPreviewError) && (
            <DevioPanel
              tone="danger"
              className="mt-6 rounded-2xl p-4 text-sm text-red-200"
            >
              {error || queueError || signalDraftError || visualPreviewError}
            </DevioPanel>
          )}

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <DevioMetricCard
              label="Posts 24h"
              value={metrics?.posting.posts24h ?? "—"}
              detail={`${metrics?.posting.posts7d ?? "—"} in 7d`}
              hot
            />
            <DevioMetricCard
              label="Live Window"
              value={metrics?.liveWindow?.recap.mode ?? "—"}
              detail={
                metrics?.liveWindow?.recap.selfStopConfigured
                  ? `self-stop ${metrics.liveWindow.recap.maxRuntimeMinutes ?? "?"}m`
                  : "self-stop off"
              }
              hot
            />
            <DevioMetricCard
              label="Autonomy Receipts"
              value={metrics?.autonomy?.receipts.total ?? "—"}
              detail={`${metrics?.autonomy?.receipts.pendingReview ?? "—"} pending review`}
              hot
            />
            <DevioMetricCard
              label="Queue Pending"
              value={queue?.summary.pending ?? "—"}
              detail={`${queue?.summary.receipts ?? "—"} review receipts`}
              hot
            />
            <DevioMetricCard
              label="Global Alpha"
              value={queue?.globalAlphaSummary?.pending ?? "—"}
              detail={
                queue?.globalAlphaSummary
                  ? `${queue.globalAlphaSummary.total} scout items · top ${Math.round(
                      queue.globalAlphaSummary.topConfidence * 100,
                    )}%`
                  : "read-only scout queue"
              }
              hot
            />
            <DevioMetricCard
              label="Signal Drafts"
              value={signalDrafts?.summary.pending ?? "—"}
              detail={`${signalDrafts?.summary.receipts ?? "—"} signal receipts`}
              hot
            />
            <DevioMetricCard
              label="Poll Cadence"
              value={metrics ? `${metrics.social.pollIntervalMinutes}m` : "—"}
              detail={metrics?.social.account ?? "@D0xedDevi0"}
            />
          </div>

          <DevioPanel tone="default" className="mt-6 p-5">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-2xl font-black text-white">
                  Human-in-the-loop Reply Queue
                </h2>
                <p className="mt-1 text-sm text-white/45">
                  Review mention text, risk flags, confidence, and proposed
                  reply before automation escalates. Live posting stays locked
                  unless X write credentials and APPROVE EXECUTION are
                  configured server-side.
                </p>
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
              <DevioMetricCard
                label="Pending"
                value={queue?.summary.pending ?? "—"}
              />
              <DevioMetricCard
                label="Approved"
                value={queue?.summary.approved ?? "—"}
              />
              <DevioMetricCard
                label="Rejected"
                value={queue?.summary.rejected ?? "—"}
              />
              <DevioMetricCard
                label="Unsafe"
                value={queue?.summary.unsafe ?? "—"}
              />
              <DevioMetricCard
                label="Regenerated"
                value={queue?.summary.regenerated ?? "—"}
              />
              <DevioMetricCard
                label="Global Alpha"
                value={queue?.globalAlphaSummary?.total ?? "—"}
              />
            </div>
            <div className="mt-4 rounded-2xl border border-base-blue/20 bg-base-blue/[0.06] p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h3 className="text-lg font-black text-white">
                    Global Alpha Scout Review
                  </h3>
                  <p className="mt-1 text-sm leading-6 text-white/45">
                    Read-only candidate lane from the global-alpha scout. Shows
                    each read-only scout recommendation with action, confidence,
                    and reason only; public amplification still requires human
                    review plus the existing live-post gate.
                  </p>
                </div>
                <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-black uppercase tracking-[0.16em] text-emerald-200">
                  no public writes
                </span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs md:grid-cols-6">
                <div className="rounded-xl bg-black/30 p-3 text-white/55">
                  total <span className="font-black text-white">{queue?.globalAlphaSummary?.total ?? "—"}</span>
                </div>
                <div className="rounded-xl bg-black/30 p-3 text-white/55">
                  pending <span className="font-black text-white">{queue?.globalAlphaSummary?.pending ?? "—"}</span>
                </div>
                <div className="rounded-xl bg-black/30 p-3 text-white/55">
                  approved <span className="font-black text-white">{queue?.globalAlphaSummary?.approved ?? "—"}</span>
                </div>
                <div className="rounded-xl bg-black/30 p-3 text-white/55">
                  quote <span className="font-black text-white">{queue?.globalAlphaSummary?.recommendedQuote ?? "—"}</span>
                </div>
                <div className="rounded-xl bg-black/30 p-3 text-white/55">
                  repost <span className="font-black text-white">{queue?.globalAlphaSummary?.recommendedRepost ?? "—"}</span>
                </div>
                <div className="rounded-xl bg-black/30 p-3 text-white/55">
                  top <span className="font-black text-white">{queue?.globalAlphaSummary ? `${Math.round(queue.globalAlphaSummary.topConfidence * 100)}%` : "—"}</span>
                </div>
              </div>
              <p className="mt-3 text-xs text-white/35">
                Latest scout queue update: {formatDate(queue?.globalAlphaSummary?.latestQueuedAt)}
              </p>
            </div>
            <div className="mt-5 space-y-4">
              {(queue?.items ?? []).length === 0 && (
                <p className="text-sm text-white/40">
                  No reply queue items loaded yet.
                </p>
              )}
              {queue?.items.map((item) => {
                const posture =
                  item.actionPosture ?? fallbackReplyActionPosture(item);
                return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-white/10 bg-black/30 p-4"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={cx(
                            "rounded-full border px-2 py-1 font-bold uppercase tracking-[0.14em]",
                            statusTone(item.status),
                          )}
                        >
                          {item.status}
                        </span>
                        <span className="rounded-full bg-white/10 px-2 py-1 text-white/65">
                          {item.styleTag}
                        </span>
                        <span className="text-white/35">
                          confidence {Math.round(item.confidence * 100)}%
                        </span>
                        <span className="font-terminal text-white/30">
                          mention {shortId(item.mentionId)}
                        </span>
                        {item.globalAlpha && (
                          <span className="rounded-full border border-base-blue/30 bg-base-blue/10 px-2 py-1 text-base-blue-light">
                            global alpha · {item.globalAlpha.recommendedAction} · {item.globalAlpha.confidenceLabel}
                          </span>
                        )}
                        <span className="text-white/30">
                          {formatDate(item.updatedAt)}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-white/80">
                        @{item.mentionAuthor.replace(/^@/, "")}
                      </p>
                      <p className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm leading-6 text-white/70">
                        {item.mentionText}
                      </p>
                      {item.globalAlpha && (
                        <div className="mt-3 rounded-xl border border-base-blue/20 bg-base-blue/[0.07] p-3 text-xs text-white/60">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full border border-base-blue/35 bg-base-blue/10 px-2 py-1 font-black uppercase tracking-[0.14em] text-base-blue-light">
                              recommended {item.globalAlpha.recommendedAction}
                            </span>
                            <span className="rounded-full border border-white/10 bg-black/25 px-2 py-1 font-terminal text-white/45">
                              source {item.globalAlpha.source}
                            </span>
                            <span className="rounded-full border border-white/10 bg-black/25 px-2 py-1 font-terminal text-white/45">
                              confidence {item.globalAlpha.confidenceLabel}
                            </span>
                          </div>
                          <p className="mt-2 leading-5 text-white/45">
                            Reason: {item.globalAlpha.reason}. This is a
                            read-only scout recommendation; Approve/Reject only
                            changes review state and live posting remains behind
                            the final APPROVE EXECUTION gate.
                          </p>
                        </div>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {item.riskFlags.length === 0 && (
                          <span className="rounded-full bg-emerald-400/10 px-2 py-1 text-xs text-emerald-200">
                            no risk flags
                          </span>
                        )}
                        {item.riskFlags.map((flag) => (
                          <span
                            key={flag}
                            className="rounded-full border border-orange-400/20 bg-orange-400/10 px-2 py-1 text-xs text-orange-100"
                          >
                            {flag}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="w-full lg:w-[28rem]">
                      <label className="text-xs font-black uppercase tracking-[0.18em] text-white/35">
                        Proposed reply
                      </label>
                      <textarea
                        value={edits[item.id] ?? item.proposedReply}
                        onChange={(event) =>
                          setEdits((prev) => ({
                            ...prev,
                            [item.id]: event.target.value,
                          }))
                        }
                        className="mt-2 min-h-32 w-full rounded-xl border border-base-blue/20 bg-black/45 p-3 text-sm leading-6 text-white outline-none transition focus:border-base-blue/60"
                      />
                      <input
                        value={notes[item.id] ?? ""}
                        onChange={(event) =>
                          setNotes((prev) => ({
                            ...prev,
                            [item.id]: event.target.value,
                          }))
                        }
                        placeholder="Optional admin note for receipt / prompt tuning"
                        className="mt-2 w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white outline-none transition placeholder:text-white/25 focus:border-base-blue/50"
                      />
                      <div className="mt-2 rounded-xl border border-white/10 bg-black/25 p-3 text-xs text-white/55">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={cx(
                              "rounded-full border px-2 py-1 font-black uppercase tracking-[0.14em]",
                              posture.canPostLive
                                ? "border-emerald-400/35 bg-emerald-400/10 text-emerald-200"
                                : "border-orange-400/35 bg-orange-400/10 text-orange-200",
                            )}
                          >
                            {posture.label}
                          </span>
                          {posture.reasons.map((reason) => (
                            <span
                              key={reason}
                              className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 font-terminal text-white/45"
                            >
                              {reason}
                            </span>
                          ))}
                        </div>
                        <p className="mt-2 leading-5 text-white/40">
                          Live posting requires approved status, clear link
                          analysis, and media grounding before the final APPROVE
                          EXECUTION gate.
                        </p>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        {(
                          [
                            ["approved", "Approve"],
                            ["posted", "Post Live"],
                            ["regenerated", "Regenerate"],
                            ["rejected", "Reject"],
                            ["unsafe", "Mark Unsafe"],
                          ] as const
                        ).map(([action, label]) => (
                          <button
                            key={action}
                            onClick={() => submitQueueAction(item, action)}
                            disabled={
                              Boolean(actionLoading) ||
                              !queueSignature ||
                              (action === "posted" && !posture.canPostLive)
                            }
                            className={cx(
                              "rounded-xl px-3 py-2 text-xs font-black uppercase tracking-[0.12em] transition disabled:cursor-not-allowed disabled:opacity-50",
                              action === "approved" &&
                                "bg-emerald-500/90 text-white hover:bg-emerald-400",
                              action === "posted" &&
                                "bg-base-blue/90 text-white hover:bg-base-blue-light",
                              action === "regenerated" &&
                                "bg-purple-500/80 text-white hover:bg-purple-400",
                              action === "rejected" &&
                                "bg-orange-500/80 text-white hover:bg-orange-400",
                              action === "unsafe" &&
                                "bg-red-500/80 text-white hover:bg-red-400",
                            )}
                          >
                            {actionLoading === `${item.id}:${action}`
                              ? "Saving…"
                              : label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          </DevioPanel>

          <DevioPanel tone="default" className="mt-6 p-5">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-2xl font-black text-white">
                  Reply Receipt Ledger
                </h2>
                <p className="mt-1 text-sm text-white/45">
                  Audit trail for admin queue decisions: approvals, edits,
                  rejects, unsafe marks, and live-post receipt attempts with
                  sanitized actor labels.
                </p>
              </div>
              <DevioStatusPill
                active
                tone="blue"
                label={`${queue?.receiptLedger?.summary.total ?? 0} receipts`}
              />
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <DevioMetricCard
                label="Ledger Approved"
                value={queue?.receiptLedger?.summary.approved ?? "—"}
              />
              <DevioMetricCard
                label="Ledger Rejected"
                value={queue?.receiptLedger?.summary.rejected ?? "—"}
              />
              <DevioMetricCard
                label="Ledger Edited"
                value={queue?.receiptLedger?.summary.regenerated ?? "—"}
              />
              <DevioMetricCard
                label="Ledger Unsafe"
                value={queue?.receiptLedger?.summary.unsafe ?? "—"}
              />
              <DevioMetricCard
                label="Ledger Posted"
                value={queue?.receiptLedger?.summary.posted ?? "—"}
              />
            </div>
            <div className="mt-5 space-y-3">
              {(queue?.receiptLedger?.items ?? []).length === 0 && (
                <p className="text-sm text-white/40">
                  No reply queue receipts recorded yet.
                </p>
              )}
              {queue?.receiptLedger?.items.slice(0, 8).map((receipt) => (
                <div
                  key={receipt.id}
                  className="rounded-2xl border border-white/10 bg-black/30 p-4"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={cx(
                        "rounded-full border px-2 py-1 font-bold uppercase tracking-[0.14em]",
                        statusTone(receipt.action),
                      )}
                    >
                      {receipt.action}
                    </span>
                    <span className="rounded-full bg-white/10 px-2 py-1 font-terminal text-white/60">
                      {receipt.actorLabel}
                    </span>
                    {receipt.hasNote && (
                      <span className="rounded-full border border-base-blue/25 bg-base-blue/10 px-2 py-1 text-base-blue-light">
                        note captured
                      </span>
                    )}
                    {receipt.hasReplyDiff && (
                      <span className="rounded-full border border-purple-300/25 bg-purple-400/10 px-2 py-1 text-purple-100">
                        reply edited
                      </span>
                    )}
                    <span className="font-terminal text-white/30">
                      item {shortId(receipt.queueItemId)}
                    </span>
                    <span className="text-white/30">
                      {formatDate(receipt.createdAt)}
                    </span>
                  </div>
                  {receipt.finalReplyPreview && (
                    <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm leading-6 text-white/65">
                      {receipt.finalReplyPreview}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </DevioPanel>

          <DevioPanel tone="default" className="mt-6 p-5">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-2xl font-black text-white">
                  Signal-to-Post Draft Queue
                </h2>
                <p className="mt-1 text-sm text-white/45">
                  Paper trading signals become editable X drafts only after
                  wallet-gated review. No live posting from this panel.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <span
                  className={cx(
                    "rounded-full border px-3 py-1 text-xs font-black uppercase tracking-[0.16em]",
                    signalDrafts?.livePostingEnabled
                      ? "border-red-400/40 bg-red-400/10 text-red-200"
                      : "border-emerald-400/40 bg-emerald-400/10 text-emerald-200",
                  )}
                >
                  {signalDrafts?.livePostingEnabled
                    ? "live posting enabled"
                    : "review-first / no auto-post"}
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
              <DevioMetricCard
                label="Pending"
                value={signalDrafts?.summary.pending ?? "—"}
              />
              <DevioMetricCard
                label="Approved"
                value={signalDrafts?.summary.approved ?? "—"}
              />
              <DevioMetricCard
                label="Rejected"
                value={signalDrafts?.summary.rejected ?? "—"}
              />
              <DevioMetricCard
                label="Unsafe"
                value={signalDrafts?.summary.unsafe ?? "—"}
              />
              <DevioMetricCard
                label="Avg Safety"
                value={
                  signalDrafts
                    ? `${signalDrafts.tradingSummary.averageSafetyScore}/100`
                    : "—"
                }
              />
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 text-xs md:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-black/25 p-3 text-white/55">
                Signals:{" "}
                <span className="font-black text-white">
                  {signalDrafts?.tradingSummary.total ?? "—"}
                </span>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/25 p-3 text-white/55">
                Buy/Caution/Block:{" "}
                <span className="font-black text-white">
                  {signalDrafts
                    ? `${signalDrafts.tradingSummary.buy}/${signalDrafts.tradingSummary.caution}/${signalDrafts.tradingSummary.block}`
                    : "—"}
                </span>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/25 p-3 text-white/55">
                Max loss:{" "}
                <span className="font-black text-white">
                  {signalDrafts ? `${signalDrafts.safety.maxLossEth} ETH` : "—"}
                </span>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/25 p-3 text-white/55">
                Live execution:{" "}
                <span className="font-black text-white">
                  {signalDrafts?.safety.liveExecutionEnabled
                    ? "enabled"
                    : "disabled"}
                </span>
              </div>
            </div>
            <div className="mt-5 space-y-4">
              {(signalDrafts?.items ?? []).length === 0 && (
                <p className="text-sm text-white/40">
                  No signal drafts loaded yet. Add paper signals, then refresh.
                </p>
              )}
              {signalDrafts?.items.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-white/10 bg-black/30 p-4"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={cx(
                            "rounded-full border px-2 py-1 font-bold uppercase tracking-[0.14em]",
                            statusTone(item.status),
                          )}
                        >
                          {item.status}
                        </span>
                        <span className="rounded-full bg-white/10 px-2 py-1 text-white/65">
                          {item.safetyDecision}
                        </span>
                        <span className="rounded-full bg-base-blue/10 px-2 py-1 text-base-blue-light">
                          {item.outcome}
                        </span>
                        <span className="text-white/35">
                          safety {item.safetyScore}/100
                        </span>
                        <span className="text-white/35">
                          risk {item.riskScore}/100
                        </span>
                        <span className="font-terminal text-white/30">
                          signal {shortId(item.signalId)}
                        </span>
                        <span className="text-white/30">
                          {formatDate(item.updatedAt)}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-white/80">
                        {item.pair} · {shortId(item.tokenAddress)} · pool{" "}
                        {shortId(item.poolAddress)}
                      </p>
                      <p className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm leading-6 text-white/70">
                        {item.thesis}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {item.riskFlags.length === 0 && (
                          <span className="rounded-full bg-emerald-400/10 px-2 py-1 text-xs text-emerald-200">
                            no risk flags
                          </span>
                        )}
                        {item.riskFlags.map((flag) => (
                          <span
                            key={flag}
                            className="rounded-full border border-orange-400/20 bg-orange-400/10 px-2 py-1 text-xs text-orange-100"
                          >
                            {flag}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="w-full lg:w-[28rem]">
                      <label className="text-xs font-black uppercase tracking-[0.18em] text-white/35">
                        Draft X post
                      </label>
                      <textarea
                        value={signalEdits[item.id] ?? item.draftText}
                        onChange={(event) =>
                          setSignalEdits((prev) => ({
                            ...prev,
                            [item.id]: event.target.value,
                          }))
                        }
                        className="mt-2 min-h-32 w-full rounded-xl border border-base-blue/20 bg-black/45 p-3 text-sm leading-6 text-white outline-none transition focus:border-base-blue/60"
                      />
                      <div className="mt-1 text-right text-[11px] text-white/35">
                        {(signalEdits[item.id] ?? item.draftText).length}/280
                      </div>
                      <input
                        value={signalNotes[item.id] ?? ""}
                        onChange={(event) =>
                          setSignalNotes((prev) => ({
                            ...prev,
                            [item.id]: event.target.value,
                          }))
                        }
                        placeholder="Optional admin note for signal receipt"
                        className="mt-2 w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white outline-none transition placeholder:text-white/25 focus:border-base-blue/50"
                      />
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        {(
                          [
                            ["approved", "Approve Draft"],
                            ["rejected", "Reject"],
                            ["unsafe", "Mark Unsafe"],
                          ] as const
                        ).map(([action, label]) => (
                          <button
                            key={action}
                            onClick={() =>
                              submitSignalDraftAction(item, action)
                            }
                            disabled={
                              Boolean(actionLoading) || !signalDraftSignature
                            }
                            className={cx(
                              "rounded-xl px-3 py-2 text-xs font-black uppercase tracking-[0.12em] transition disabled:cursor-not-allowed disabled:opacity-50",
                              action === "approved" &&
                                "bg-emerald-500/90 text-white hover:bg-emerald-400",
                              action === "rejected" &&
                                "bg-orange-500/80 text-white hover:bg-orange-400",
                              action === "unsafe" &&
                                "bg-red-500/80 text-white hover:bg-red-400",
                            )}
                          >
                            {actionLoading === `${item.id}:${action}`
                              ? "Saving…"
                              : label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </DevioPanel>

          <DevioPanel tone="default" className="mt-6 p-5">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-2xl font-black text-white">
                  Social Learning Observability
                </h2>
                <p className="mt-1 text-sm text-white/45">
                  Metrics sync status and A/B result ledger from posted-tweets
                  receipts. Read-only: no live posting, provider calls, or wallet
                  actions are introduced by this panel.
                </p>
              </div>
              <span className="rounded-full border border-base-blue/35 bg-base-blue/10 px-3 py-1 text-xs font-black uppercase tracking-[0.16em] text-base-blue-light">
                Metrics sync status
              </span>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-white/35">
                  Last metricsSyncedAt
                </p>
                <p className="mt-2 text-lg font-black text-white">
                  {formatDate(metrics?.observability?.metricsSync.lastSyncedAt)}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-white/35">
                  Synced live posts
                </p>
                <p className="mt-2 text-2xl font-black text-emerald-200">
                  {metrics?.observability?.metricsSync.syncedLivePosts ?? "—"}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-white/35">
                  Pending live metrics
                </p>
                <p className="mt-2 text-2xl font-black text-orange-200">
                  {metrics?.observability?.metricsSync.pendingLivePosts ?? "—"}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-white/35">
                  Learning samples
                </p>
                <p className="mt-2 text-2xl font-black text-base-blue-light">
                  {metrics?.observability?.metricsSync.learningSampleSize ?? "—"}
                </p>
                <p className="mt-1 text-xs uppercase tracking-[0.14em] text-white/35">
                  {metrics?.observability?.metricsSync.learningStatus ?? "unknown"}
                </p>
              </div>
            </div>
            <div className="mt-4 rounded-2xl border border-base-blue/20 bg-base-blue/[0.06] p-4">
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-lg font-black text-white">
                    Closed-loop feedback
                  </h3>
                  <p className="text-xs text-white/45">
                    Turns synced receipts into prompt guidance without live write
                    controls.
                  </p>
                </div>
                <span className="rounded-full border border-base-blue/30 bg-base-blue/10 px-2 py-1 text-xs font-black uppercase tracking-[0.14em] text-base-blue-light">
                  {metrics?.observability?.feedbackLoop.status ?? "needs-live-metrics"}
                </span>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-black/30 p-3">
                  <p className="text-xs uppercase tracking-[0.16em] text-white/35">
                    Next action
                  </p>
                  <p className="mt-2 text-sm font-bold text-white/75">
                    {metrics?.observability?.feedbackLoop.actionLabel ??
                      "Collect live post metrics before changing cadence"}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-black/30 p-3">
                  <p className="text-xs uppercase tracking-[0.16em] text-white/35">
                    Lean styles / topics
                  </p>
                  <p className="mt-2 text-sm text-white/70">
                    {(metrics?.observability?.feedbackLoop.leanStyles ?? []).join(
                      " + ",
                    ) || "styles pending"}{" "}
                    ·{" "}
                    {(metrics?.observability?.feedbackLoop.leanTopics ?? []).join(
                      " + ",
                    ) || "topics pending"}
                  </p>
                </div>
              </div>
              <div className="mt-3 rounded-2xl border border-white/10 bg-black/25 p-3">
                <p className="text-xs uppercase tracking-[0.16em] text-white/35">
                  Prompt context
                </p>
                <p className="mt-2 text-sm leading-6 text-white/65">
                  {metrics?.observability?.feedbackLoop.promptContext ??
                    "No prompt context available yet."}
                </p>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
                  <p className="text-xs uppercase tracking-[0.16em] text-white/35">
                    Reduce / avoid
                  </p>
                  <p className="mt-2 text-sm text-white/65">
                    reduce:{" "}
                    {(metrics?.observability?.feedbackLoop.reduceTopics ?? []).join(
                      ", ",
                    ) || "—"}
                    <br />
                    avoid:{" "}
                    {(metrics?.observability?.feedbackLoop.avoidTopics ?? []).join(
                      ", ",
                    ) || "—"}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
                  <p className="text-xs uppercase tracking-[0.16em] text-white/35">
                    Weekly recommendations
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-white/65">
                    {(
                      metrics?.observability?.feedbackLoop.weeklyRecommendations ??
                      []
                    ).map((recommendation) => (
                      <li key={recommendation}>{recommendation}</li>
                    ))}
                    {(
                      metrics?.observability?.feedbackLoop.weeklyRecommendations ??
                      []
                    ).length === 0 && <li>Awaiting metrics-backed recommendations.</li>}
                  </ul>
                </div>
              </div>
            </div>
            <div className="mt-4 rounded-2xl border border-white/10 bg-black/25 p-4">
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-lg font-black text-white">
                    A/B result ledger
                  </h3>
                  <p className="text-xs text-white/45">
                    Recorded vs pending paired tests. Pending IDs stay visible so
                    the next sync can close the loop.
                  </p>
                </div>
                <span className="rounded-full border border-white/15 bg-white/[0.04] px-2 py-1 text-xs uppercase tracking-[0.14em] text-white/55">
                  latest {formatDate(metrics?.observability?.abTesting.latestRecordedAt)}
                </span>
              </div>
              <div className="grid gap-2 text-sm md:grid-cols-3">
                <div className="rounded-xl bg-white/[0.04] p-3 text-white/55">
                  total entries:{" "}
                  <span className="font-black text-white">
                    {metrics?.observability?.abTesting.total ?? "—"}
                  </span>
                </div>
                <div className="rounded-xl bg-emerald-400/10 p-3 text-emerald-100">
                  recorded:{" "}
                  <span className="font-black">
                    {metrics?.observability?.abTesting.recorded ?? "—"}
                  </span>
                </div>
                <div className="rounded-xl bg-orange-400/10 p-3 text-orange-100">
                  pending:{" "}
                  <span className="font-black">
                    {metrics?.observability?.abTesting.pending ?? "—"}
                  </span>
                </div>
              </div>
              <p className="mt-3 break-words font-terminal text-xs text-white/40">
                pendingTestIds:{" "}
                {(metrics?.observability?.abTesting.pendingTestIds ?? []).join(", ") || "—"}
              </p>
            </div>
            <div className="mt-4 space-y-3">
              {(metrics?.observability?.latestSyncedPosts ?? []).length === 0 && (
                <p className="text-sm text-white/40">
                  No synced live metric receipts loaded yet.
                </p>
              )}
              {metrics?.observability?.latestSyncedPosts.map((post, index) => (
                <div
                  key={String(post.tweetId ?? post.metricsSyncedAt ?? index)}
                  className="rounded-2xl border border-white/10 bg-black/30 p-4"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-full border border-base-blue/35 bg-base-blue/10 px-2 py-1 font-bold uppercase tracking-[0.14em] text-base-blue-light">
                          {post.style ?? "unknown"}
                        </span>
                        <span className="font-terminal text-white/35">
                          {shortId(String(post.tweetId ?? ""))}
                        </span>
                        <span className="text-white/35">
                          metricsSyncedAt {formatDate(post.metricsSyncedAt)}
                        </span>
                      </div>
                      <p className="text-sm leading-6 text-white/70">
                        {post.text ?? "—"}
                      </p>
                    </div>
                    <div className="grid min-w-full grid-cols-2 gap-2 text-xs sm:min-w-[24rem] sm:grid-cols-5">
                      <div className="rounded-xl bg-white/[0.04] p-2 text-white/55">
                        Score
                        <div className="text-lg font-black text-white">
                          {post.engagementScore}
                        </div>
                      </div>
                      <div className="rounded-xl bg-white/[0.04] p-2 text-white/55">
                        Impr
                        <div className="text-lg font-black text-white">
                          {post.metrics.impressions ?? 0}
                        </div>
                      </div>
                      <div className="rounded-xl bg-white/[0.04] p-2 text-white/55">
                        Likes
                        <div className="text-lg font-black text-white">
                          {post.metrics.likes ?? 0}
                        </div>
                      </div>
                      <div className="rounded-xl bg-white/[0.04] p-2 text-white/55">
                        Share/Reply
                        <div className="text-lg font-black text-white">
                          {post.metrics.shares ?? 0}/{post.metrics.replies ?? 0}
                        </div>
                      </div>
                      <div className="rounded-xl bg-white/[0.04] p-2 text-white/55">
                        A/B
                        <div className="text-lg font-black text-white">
                          {post.abTest
                            ? post.abTest.resultRecorded
                              ? "recorded"
                              : "pending"
                            : "—"}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </DevioPanel>

          <DevioPanel tone="default" className="mt-6 p-5">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-2xl font-black text-white">
                  Live Window Dashboard Card v1
                </h2>
                <p className="mt-1 text-sm text-white/45">
                  Receipt-backed command card for the latest bounded social-engine
                  run: status, progress, safety posture, and recap counters with
                  no write controls.
                </p>
              </div>
              <span
                className={cx(
                  "rounded-full border px-3 py-1 text-xs font-black uppercase tracking-[0.16em]",
                  liveWindowTone(metrics?.liveWindow?.card.tone),
                )}
              >
                {metrics?.liveWindow?.card.statusLabel ?? "Awaiting live window"}
              </span>
            </div>
            <div className="rounded-3xl border border-base-blue/20 bg-gradient-to-br from-base-blue/[0.16] via-black/35 to-emerald-400/[0.06] p-5 shadow-[0_0_40px_rgba(0,82,255,0.14)]">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.22em] text-base-blue-light/75">
                    Bounded live command
                  </p>
                  <h3 className="mt-2 text-4xl font-black text-white">
                    {metrics?.liveWindow?.card.mode ?? "—"}
                  </h3>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-white/55">
                    Started {formatDate(metrics?.liveWindow?.card.startedAt)} · ends{" "}
                    {formatDate(metrics?.liveWindow?.card.endsAt)} · state{" "}
                    {metrics?.liveWindow?.card.state ?? "idle"}
                  </p>
                </div>
                <div className="grid min-w-full grid-cols-2 gap-2 text-xs sm:min-w-[26rem] sm:grid-cols-4">
                  <div className="rounded-2xl border border-white/10 bg-black/30 p-3">
                    <p className="text-white/35">Elapsed</p>
                    <p className="mt-1 text-lg font-black text-white">
                      {metrics?.liveWindow?.card.elapsedMinutes !== null &&
                      typeof metrics?.liveWindow?.card.elapsedMinutes !== "undefined"
                        ? `${metrics.liveWindow.card.elapsedMinutes}m`
                        : "—"}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-black/30 p-3">
                    <p className="text-white/35">Remaining</p>
                    <p className="mt-1 text-lg font-black text-white">
                      {metrics?.liveWindow?.card.remainingMinutes !== null &&
                      typeof metrics?.liveWindow?.card.remainingMinutes !== "undefined"
                        ? `${metrics.liveWindow.card.remainingMinutes}m`
                        : "—"}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-black/30 p-3">
                    <p className="text-white/35">Live 24h</p>
                    <p className="mt-1 text-lg font-black text-white">
                      {metrics?.liveWindow?.card.livePosts24h ?? "—"}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-black/30 p-3">
                    <p className="text-white/35">Blocked</p>
                    <p className="mt-1 text-lg font-black text-white">
                      {metrics?.liveWindow?.card.blocked24h ?? "—"}
                    </p>
                  </div>
                </div>
              </div>
              <div className="mt-5">
                <div className="mb-2 flex items-center justify-between text-[11px] font-black uppercase tracking-[0.16em] text-white/35">
                  <span>Window progress</span>
                  <span>{metrics?.liveWindow?.card.progressPercent ?? 0}%</span>
                </div>
                <div className="h-3 overflow-hidden rounded-full border border-white/10 bg-black/40">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-base-blue via-base-blue-light to-emerald-300 transition-all"
                    style={{
                      width: `${metrics?.liveWindow?.card.progressPercent ?? 0}%`,
                    }}
                  />
                </div>
              </div>
              <div className="mt-5 flex flex-wrap gap-2 text-[11px] uppercase tracking-[0.14em]">
                <span className={cx("rounded-full border px-2 py-1", metrics?.liveWindow?.card.selfStopConfigured ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-200" : "border-orange-400/25 bg-orange-400/10 text-orange-200")}>
                  Self-stop: {metrics?.liveWindow?.card.selfStopConfigured ? "armed" : "missing"}
                </span>
                <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-1 text-emerald-200">
                  safe-only replies: {String(metrics?.liveWindow?.card.safeOnlyReplies ?? false)}
                </span>
                <span className="rounded-full border border-white/15 bg-white/[0.04] px-2 py-1 text-white/55">
                  backlog replies: {String(metrics?.liveWindow?.card.backlogRepliesEnabled ?? false)}
                </span>
                <span className="rounded-full border border-white/15 bg-white/[0.04] px-2 py-1 text-white/55">
                  visual engine: {String(metrics?.liveWindow?.card.visualEngineEnabled ?? false)}
                </span>
              </div>
            </div>
          </DevioPanel>

          <DevioPanel tone="default" className="mt-6 p-5">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-2xl font-black text-white">
                  Live Window Recap
                </h2>
                <p className="mt-1 text-sm text-white/45">
                  Receipt-backed summary of the latest bounded social-engine run:
                  live posts, blocked safety events, reply posture, and self-stop
                  status.
                </p>
              </div>
              <span
                className={cx(
                  "rounded-full border px-3 py-1 text-xs font-black uppercase tracking-[0.16em]",
                  metrics?.liveWindow?.recap.selfStopConfigured
                    ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                    : "border-orange-400/40 bg-orange-400/10 text-orange-200",
                )}
              >
                Self-stop {metrics?.liveWindow?.recap.selfStopConfigured ? "armed" : "missing"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <DevioMetricCard
                label="Live posts 24h"
                value={metrics?.liveWindow?.recap.livePosts24h ?? "—"}
                detail="non-dry-run posts"
              />
              <DevioMetricCard
                label="Blocked 24h"
                value={metrics?.liveWindow?.recap.blocked24h ?? "—"}
                detail="safety skipped"
              />
              <DevioMetricCard
                label="Receipts"
                value={metrics?.liveWindow?.receipts.total ?? "—"}
                detail={`${metrics?.liveWindow?.receipts.selfStopped ?? "—"} self-stops`}
              />
              <DevioMetricCard
                label="Max runtime"
                value={
                  metrics?.liveWindow?.recap.maxRuntimeMinutes
                    ? `${metrics.liveWindow.recap.maxRuntimeMinutes}m`
                    : "—"
                }
                detail={metrics?.liveWindow?.recap.mode ?? "awaiting sync"}
              />
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[0.9fr_1.1fr]">
              <div className="rounded-2xl border border-base-blue/15 bg-base-blue/[0.05] p-4">
                <p className="mb-3 text-xs font-black uppercase tracking-[0.18em] text-white/35">
                  Latest receipt
                </p>
                {metrics?.liveWindow?.receipts.latest ? (
                  <div className="space-y-2 text-sm text-white/65">
                    <p>
                      Event: <span className="font-bold text-white">{metrics.liveWindow.receipts.latest.event}</span>
                    </p>
                    <p>Generated: {formatDate(metrics.liveWindow.receipts.latest.generatedAt)}</p>
                    <p>Started: {formatDate(metrics.liveWindow.receipts.latest.window.startedAt)}</p>
                    <p>Source: {metrics.liveWindow.receipts.latest.source}</p>
                  </div>
                ) : (
                  <p className="text-sm text-white/40">
                    No live-window receipts yet. Next bounded engine start will
                    persist a receipt.
                  </p>
                )}
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
                <p className="mb-3 text-xs font-black uppercase tracking-[0.18em] text-white/35">
                  Safety posture
                </p>
                <div className="flex flex-wrap gap-2 text-[11px] uppercase tracking-[0.14em]">
                  <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-1 text-emerald-200">
                    safe-only replies: {String(metrics?.liveWindow?.recap.safeOnlyReplies ?? false)}
                  </span>
                  <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-1 text-emerald-200">
                    backlog replies: {String(metrics?.liveWindow?.recap.backlogRepliesEnabled ?? false)}
                  </span>
                  <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-1 text-emerald-200">
                    visual engine: {String(metrics?.liveWindow?.recap.visualEngineEnabled ?? false)}
                  </span>
                </div>
                <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm leading-6 text-white/65">
                  <p className="text-xs font-black uppercase tracking-[0.18em] text-white/35">
                    Latest live post
                  </p>
                  {metrics?.liveWindow?.recap.latestLivePost ? (
                    <p className="mt-2">
                      {metrics.liveWindow.recap.latestLivePost.text ?? "—"}
                    </p>
                  ) : (
                    <p className="mt-2 text-white/40">No live posts recorded in this recap.</p>
                  )}
                </div>
              </div>
            </div>
          </DevioPanel>

          <DevioPanel tone="default" className="mt-6 p-5">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-2xl font-black text-white">
                  Autonomy Decision Receipts
                </h2>
                <p className="mt-1 text-sm text-white/45">
                  Latest review-first autonomy plan receipt. This surface is
                  admin-only, advisory, and tracks whether any side-effect gate
                  was crossed.
                </p>
              </div>
              <span
                className={cx(
                  "rounded-full border px-3 py-1 text-xs font-black uppercase tracking-[0.16em]",
                  metrics?.autonomy?.safety.livePostExecuted ||
                    metrics?.autonomy?.safety.tradeExecuted ||
                    metrics?.autonomy?.safety.providerCallExecuted
                    ? "border-red-400/40 bg-red-400/10 text-red-200"
                    : "border-emerald-400/40 bg-emerald-400/10 text-emerald-200",
                )}
              >
                {metrics?.autonomy?.safety.reviewFirst
                  ? "review-first"
                  : "awaiting sync"}
              </span>
            </div>
            {metrics?.autonomy?.receipts.latest ? (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[0.8fr_1.2fr]">
                <div className="rounded-2xl border border-base-blue/15 bg-base-blue/[0.05] p-4">
                  <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full border border-base-blue/35 bg-base-blue/10 px-2 py-1 font-black uppercase tracking-[0.14em] text-base-blue-light">
                      {metrics.autonomy.receipts.latest.review.status}
                    </span>
                    <span className="text-white/35">
                      {formatDate(metrics.autonomy.receipts.latest.generatedAt)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-xl bg-black/25 p-3">
                      <p className="text-white/35">Daily</p>
                      <p className="text-lg font-black text-white">
                        {metrics.autonomy.receipts.latest.summary.dailyGoalCount}
                      </p>
                    </div>
                    <div className="rounded-xl bg-black/25 p-3">
                      <p className="text-white/35">Weekly</p>
                      <p className="text-lg font-black text-white">
                        {metrics.autonomy.receipts.latest.summary.weeklyGoalCount}
                      </p>
                    </div>
                    <div className="rounded-xl bg-black/25 p-3">
                      <p className="text-white/35">Actions</p>
                      <p className="text-lg font-black text-white">
                        {
                          metrics.autonomy.receipts.latest.summary
                            .recommendedActionCount
                        }
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 rounded-xl border border-white/10 bg-black/20 p-3 text-xs leading-5 text-white/45">
                    Source: {metrics.autonomy.receipts.latest.source}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
                  <p className="mb-3 text-xs font-black uppercase tracking-[0.18em] text-white/35">
                    Recommended next actions
                  </p>
                  <div className="space-y-2">
                    {metrics.autonomy.receipts.latest.recommendedActions.map(
                      (item) => (
                        <div
                          key={item}
                          className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm leading-6 text-white/70"
                        >
                          {item}
                        </div>
                      ),
                    )}
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2 text-[11px] uppercase tracking-[0.14em]">
                    <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-1 text-emerald-200">
                      live post executed: {String(metrics.autonomy.safety.livePostExecuted)}
                    </span>
                    <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-1 text-emerald-200">
                      trade executed: {String(metrics.autonomy.safety.tradeExecuted)}
                    </span>
                    <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-1 text-emerald-200">
                      provider call executed: {String(metrics.autonomy.safety.providerCallExecuted)}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="rounded-2xl border border-white/10 bg-black/20 p-4 text-sm text-white/45">
                No autonomy decision receipts persisted yet. Run the advisory
                one-shot planner in dry-run/review mode to populate this lane.
              </p>
            )}
          </DevioPanel>

          <DevioPanel tone="default" className="mt-6 p-5">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-2xl font-black text-white">
                  Weekly Self-Improvement Loop
                </h2>
                <p className="mt-1 text-sm text-white/45">
                  Receipt-fed recommendations for the next social cycle —
                  admin-only so public copy stays human, not mechanical.
                </p>
              </div>
              <span
                className={cx(
                  "rounded-full border px-3 py-1 text-xs font-black uppercase tracking-[0.16em]",
                  metrics?.learning.report?.status === "live"
                    ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                    : "border-orange-400/40 bg-orange-400/10 text-orange-200",
                )}
              >
                {metrics?.learning.report?.status ?? "syncing"}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.2fr_0.8fr]">
              <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
                <p className="mb-3 text-xs font-black uppercase tracking-[0.18em] text-white/35">
                  Weekly recommendations
                </p>
                <div className="space-y-2">
                  {(
                    metrics?.learning.report?.weeklyRecommendations ?? [
                      "Sign and load ops metrics to view learning recommendations.",
                    ]
                  ).map((item) => (
                    <div
                      key={item}
                      className="rounded-xl border border-base-blue/10 bg-base-blue/[0.06] p-3 text-sm leading-6 text-white/70"
                    >
                      {item}
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
                <p className="mb-3 text-xs font-black uppercase tracking-[0.18em] text-white/35">
                  Admin lessons
                </p>
                <div className="mb-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-white/[0.04] p-3">
                    <p className="text-white/35">Samples</p>
                    <p className="text-lg font-black text-white">
                      {metrics?.learning.report?.sampleSize ?? "—"}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/[0.04] p-3">
                    <p className="text-white/35">Model</p>
                    <p className="truncate text-sm font-black text-white">
                      {metrics?.learning.report?.adminOnly.modelStatus ?? "—"}
                    </p>
                  </div>
                </div>
                <ul className="space-y-2 text-sm text-white/60">
                  {(metrics?.learning.report?.adminOnly.topLessons ?? []).map(
                    (lesson) => (
                      <li
                        key={lesson}
                        className="rounded-xl border border-white/10 bg-white/[0.03] p-3"
                      >
                        {lesson}
                      </li>
                    ),
                  )}
                </ul>
                {metrics?.learning.report?.adminOnly.needsLiveMetrics && (
                  <p className="mt-3 text-xs text-orange-200/70">
                    Live metrics sync is still fallback-only; keep dry-run safe
                    until X read credentials are verified.
                  </p>
                )}
              </div>
            </div>
            {metrics?.learning.report?.promptContext && (
              <p className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-3 text-xs leading-5 text-white/40">
                {metrics.learning.report.promptContext}
              </p>
            )}
          </DevioPanel>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <DevioPanel tone="subtle" className="p-5 lg:col-span-2">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-xl font-black text-white">Latest Posts</h2>
                <span className="text-xs uppercase tracking-[0.2em] text-white/35">
                  receipts
                </span>
              </div>
              <div className="space-y-3">
                {(metrics?.posting.latest ?? []).length === 0 && (
                  <p className="text-sm text-white/40">
                    No post receipts loaded yet.
                  </p>
                )}
                {metrics?.posting.latest.map((post, i) => (
                  <div
                    key={`${post.tweetId ?? i}`}
                    className="rounded-2xl border border-base-blue/10 bg-black/25 p-4"
                  >
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-white/35">
                      <span className="rounded-full bg-base-blue/10 px-2 py-1 text-base-blue-light">
                        {post.style ?? "post"}
                      </span>
                      <span>{post.platform ?? "twitter"}</span>
                      <span>{formatDate(post.postedAt)}</span>
                      <span>{post.dryRun ? "dry-run" : "live"}</span>
                      {post.tweetId && (
                        <span className="font-terminal">
                          {shortId(post.tweetId)}
                        </span>
                      )}
                      {post.visualPlan && (
                        <span
                          className={cx(
                            "rounded-full border px-2 py-1 font-bold uppercase tracking-[0.12em]",
                            visualModeTone(post.visualPlan.mode),
                          )}
                        >
                          visual {post.visualPlan.mode}
                        </span>
                      )}
                    </div>
                    <p className="text-sm leading-6 text-white/75">
                      {post.text ?? "—"}
                    </p>
                    {post.visualPlan && (
                      <div className="mt-3 rounded-xl border border-base-blue/10 bg-base-blue/[0.04] p-3 text-xs leading-5 text-white/50">
                        <div className="mb-1 flex flex-wrap gap-2 text-[11px] uppercase tracking-[0.14em] text-base-blue-light/70">
                          <span>
                            {post.visualPlan.aspectRatio ?? "landscape"}
                          </span>
                          <span>
                            {post.visualPlan.platform ??
                              post.platform ??
                              "twitter"}
                          </span>
                          <span>
                            {post.visualPlan.shouldGenerate
                              ? "generation gated ready"
                              : "prompt-only"}
                          </span>
                        </div>
                        <p>{compactPrompt(post.visualPlan.prompt)}</p>
                        {post.visualPlan.reason && (
                          <p className="mt-2 text-white/35">
                            Gate: {post.visualPlan.reason}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </DevioPanel>

            <DevioPanel tone="subtle" className="p-5">
              <h2 className="mb-4 text-xl font-black text-white">
                Visual Planner
              </h2>
              <div className="mb-4 rounded-2xl border border-base-blue/15 bg-base-blue/[0.04] p-4">
                <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="text-xs font-black uppercase tracking-[0.18em] text-base-blue-light/70">
                      Admin preview loop
                    </p>
                    <p className="mt-1 text-xs leading-5 text-white/45">
                      Builds a sanitized prompt + gate receipt only. Provider
                      calls, media uploads, and live posting remain disabled.
                    </p>
                  </div>
                  <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-1 text-[11px] font-black uppercase tracking-[0.12em] text-emerald-200">
                    preview-only
                  </span>
                </div>
                <textarea
                  value={visualPreviewForm.text}
                  onChange={(event) =>
                    setVisualPreviewForm((prev) => ({
                      ...prev,
                      text: event.target.value,
                    }))
                  }
                  placeholder="Paste approved post copy or draft context to preview a Base-blue visual prompt"
                  className="min-h-24 w-full rounded-xl border border-base-blue/20 bg-black/45 p-3 text-xs leading-5 text-white outline-none transition placeholder:text-white/25 focus:border-base-blue/60"
                />
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(
                    [
                      ["style", "Style"],
                      ["topic", "Topic"],
                      ["platform", "Platform"],
                    ] as const
                  ).map(([key, label]) => (
                    <input
                      key={key}
                      value={visualPreviewForm[key]}
                      onChange={(event) =>
                        setVisualPreviewForm((prev) => ({
                          ...prev,
                          [key]: event.target.value,
                        }))
                      }
                      placeholder={label}
                      className="rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white outline-none transition placeholder:text-white/25 focus:border-base-blue/50"
                    />
                  ))}
                </div>
                <input
                  value={visualPreviewForm.note}
                  onChange={(event) =>
                    setVisualPreviewForm((prev) => ({
                      ...prev,
                      note: event.target.value,
                    }))
                  }
                  placeholder="Optional receipt note"
                  className="mt-2 w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white outline-none transition placeholder:text-white/25 focus:border-base-blue/50"
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    onClick={submitVisualPreview}
                    disabled={visualPreviewLoading || !visualPreviewSignature}
                    className="rounded-xl bg-base-blue/90 px-4 py-2 text-xs font-black uppercase tracking-[0.16em] text-white transition hover:bg-base-blue-light disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {visualPreviewLoading ? "Previewing…" : "Preview Visual"}
                  </button>
                  <button
                    onClick={() => loadVisualPreviewReceipts()}
                    disabled={visualPreviewLoading || !visualPreviewSignature}
                    className="rounded-xl border border-base-blue/35 bg-base-blue/10 px-4 py-2 text-xs font-black uppercase tracking-[0.16em] text-base-blue-light transition hover:bg-base-blue/20 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Refresh Receipts
                  </button>
                </div>
                {visualPreview?.preview && (
                  <div className="mt-4 rounded-xl border border-purple-400/15 bg-purple-400/[0.04] p-3 text-xs leading-5 text-white/55">
                    <div className="mb-2 flex flex-wrap gap-2 text-[11px] uppercase tracking-[0.14em]">
                      <span
                        className={cx(
                          "rounded-full border px-2 py-1",
                          visualModeTone(visualPreview.preview.visualPlan.mode),
                        )}
                      >
                        {visualPreview.preview.visualPlan.mode}
                      </span>
                      <span>provider calls: disabled</span>
                      <span>live post: disabled</span>
                    </div>
                    <p>
                      {compactPrompt(
                        visualPreview.preview.visualPlan.prompt,
                        260,
                      )}
                    </p>
                    {visualPreview.preview.visualPlan.reason && (
                      <p className="mt-2 text-white/35">
                        Gate: {visualPreview.preview.visualPlan.reason}
                      </p>
                    )}
                  </div>
                )}
              </div>
              <div className="mb-4 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-2xl border border-base-blue/10 bg-base-blue/[0.06] p-3">
                  <p className="text-white/35">Plans</p>
                  <p className="mt-1 text-2xl font-black text-white">
                    {metrics?.visual?.totalPlanned ?? "—"}
                  </p>
                </div>
                <div className="rounded-2xl border border-purple-400/10 bg-purple-400/[0.06] p-3">
                  <p className="text-white/35">Generate-ready</p>
                  <p className="mt-1 text-2xl font-black text-white">
                    {metrics?.visual?.generateReady ?? "—"}
                  </p>
                </div>
              </div>
              <div className="mb-4 flex flex-wrap gap-2 text-xs">
                {Object.entries(metrics?.visual?.byMode ?? {}).map(
                  ([mode, count]) => (
                    <span
                      key={mode}
                      className={cx(
                        "rounded-full border px-2 py-1 font-bold uppercase tracking-[0.12em]",
                        visualModeTone(mode),
                      )}
                    >
                      {mode}: {count}
                    </span>
                  ),
                )}
                {Object.keys(metrics?.visual?.byMode ?? {}).length === 0 && (
                  <span className="text-white/40">
                    No visual plans logged yet.
                  </span>
                )}
              </div>
              <div className="space-y-3">
                {(visualPreview?.receipts ?? []).slice(0, 3).map((receipt) => (
                  <div
                    key={receipt.id}
                    className="rounded-2xl border border-emerald-400/10 bg-emerald-400/[0.04] p-4"
                  >
                    <div className="mb-2 flex flex-wrap gap-2 text-xs text-white/35">
                      <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-1 font-bold uppercase text-emerald-200">
                        previewed
                      </span>
                      <span>{formatDate(receipt.createdAt)}</span>
                      <span>provider disabled</span>
                    </div>
                    <p className="text-xs leading-5 text-white/55">
                      {compactPrompt(receipt.visualPlan.prompt, 220)}
                    </p>
                    {receipt.note && (
                      <p className="mt-2 text-xs text-white/35">
                        {receipt.note}
                      </p>
                    )}
                  </div>
                ))}
                {(visualPreview?.receipts ?? []).slice(0, 3).length === 0 &&
                  (metrics?.visual?.latest ?? []).slice(0, 4).map((plan, i) => (
                    <div
                      key={`${plan.tweetId ?? i}`}
                      className="rounded-2xl border border-white/10 bg-black/25 p-4"
                    >
                      <div className="mb-2 flex flex-wrap gap-2 text-xs text-white/35">
                        <span
                          className={cx(
                            "rounded-full border px-2 py-1 font-bold uppercase",
                            visualModeTone(plan.mode),
                          )}
                        >
                          {plan.mode}
                        </span>
                        <span>{formatDate(plan.postedAt)}</span>
                        <span className="font-terminal">
                          {shortId(plan.tweetId)}
                        </span>
                      </div>
                      <p className="text-xs leading-5 text-white/55">
                        {compactPrompt(plan.prompt, 260)}
                      </p>
                      {plan.reason && (
                        <p className="mt-2 text-xs text-white/35">
                          {plan.reason}
                        </p>
                      )}
                    </div>
                  ))}
              </div>
            </DevioPanel>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <DevioPanel tone="subtle" className="p-5">
              <h2 className="mb-4 text-xl font-black text-white">
                Safety Rails
              </h2>
              <div className="space-y-3 text-sm">
                <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
                  <p className="text-white/40">Kill Switch</p>
                  <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap text-xs text-white/65">
                    {JSON.stringify(metrics?.safety.killSwitch ?? {}, null, 2)}
                  </pre>
                </div>
                <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
                  <p className="text-white/40">Circuit Breaker</p>
                  <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap text-xs text-white/65">
                    {JSON.stringify(
                      metrics?.safety.circuitBreaker ?? {},
                      null,
                      2,
                    )}
                  </pre>
                </div>
              </div>
            </DevioPanel>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <DevioPanel tone="subtle" className="p-5">
              <h2 className="mb-4 text-xl font-black text-white">
                Engagement Feed
              </h2>
              <div className="space-y-3">
                {(metrics?.engagement.latest ?? []).length === 0 && (
                  <p className="text-sm text-white/40">
                    No engagement receipts loaded yet.
                  </p>
                )}
                {metrics?.engagement.latest.map((entry, i) => (
                  <div
                    key={`${entry.tweetId ?? i}`}
                    className="rounded-2xl border border-white/10 bg-black/25 p-4"
                  >
                    <div className="mb-2 flex flex-wrap gap-2 text-xs text-white/35">
                      <span className="rounded-full bg-white/10 px-2 py-1 text-white/70">
                        {entry.type ?? "event"}
                      </span>
                      <span>{formatDate(entry.timestamp)}</span>
                      <span className="font-terminal">
                        target {shortId(entry.targetTweetId)}
                      </span>
                    </div>
                    <p className="text-sm text-white/70">
                      {entry.replyText || entry.reason || "—"}
                    </p>
                  </div>
                ))}
              </div>
            </DevioPanel>

            <DevioPanel tone="subtle" className="p-5">
              <h2 className="mb-4 text-xl font-black text-white">
                Review Receipts
              </h2>
              <div className="space-y-3">
                {(queue?.receipts ?? []).length === 0 &&
                  (signalDrafts?.receipts ?? []).length === 0 && (
                    <p className="text-sm text-white/40">
                      No review receipts loaded yet.
                    </p>
                  )}
                {signalDrafts?.receipts.map((receipt) => (
                  <div
                    key={receipt.id}
                    className="rounded-2xl border border-base-blue/10 bg-black/25 p-4"
                  >
                    <div className="mb-2 flex flex-wrap gap-2 text-xs text-white/35">
                      <span
                        className={cx(
                          "rounded-full border px-2 py-1 font-bold uppercase",
                          statusTone(receipt.action),
                        )}
                      >
                        {receipt.action}
                      </span>
                      <span className="rounded-full bg-base-blue/10 px-2 py-1 text-base-blue-light">
                        signal draft
                      </span>
                      <span>{formatDate(receipt.createdAt)}</span>
                      <span className="font-terminal">
                        item {shortId(receipt.draftItemId)}
                      </span>
                    </div>
                    {receipt.note && (
                      <p className="text-sm text-white/55">{receipt.note}</p>
                    )}
                    <p className="mt-2 text-sm leading-6 text-white/70">
                      {receipt.finalText}
                    </p>
                  </div>
                ))}
                {queue?.receipts.map((receipt) => (
                  <div
                    key={receipt.id}
                    className="rounded-2xl border border-white/10 bg-black/25 p-4"
                  >
                    <div className="mb-2 flex flex-wrap gap-2 text-xs text-white/35">
                      <span
                        className={cx(
                          "rounded-full border px-2 py-1 font-bold uppercase",
                          statusTone(receipt.action),
                        )}
                      >
                        {receipt.action}
                      </span>
                      <span className="rounded-full bg-white/10 px-2 py-1 text-white/60">
                        reply queue
                      </span>
                      <span>{formatDate(receipt.createdAt)}</span>
                      <span className="font-terminal">
                        item {shortId(receipt.queueItemId)}
                      </span>
                    </div>
                    {receipt.note && (
                      <p className="text-sm text-white/55">{receipt.note}</p>
                    )}
                    {receipt.finalReply && (
                      <p className="mt-2 text-sm leading-6 text-white/70">
                        {receipt.finalReply}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </DevioPanel>
          </div>
        </div>
      </section>
    </PageContainer>
  );
}
