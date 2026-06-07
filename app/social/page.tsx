"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import NavBar from "@/app/components/NavBar";
import type {
  PublicSocialProofResponse,
  SocialFeedResponse,
  SocialStatusResponse,
} from "@/app/lib/public-status";

// ── Config ────────────────────────────────────────────────────────────────────

const TWITTER_HANDLE = process.env.NEXT_PUBLIC_TWITTER_HANDLE ?? "D0xedDevi0";

// ── Types ─────────────────────────────────────────────────────────────────────

type FeedResponse = SocialFeedResponse;
type StatusResponse = SocialStatusResponse;
type ProofResponse = PublicSocialProofResponse;

// ── Helpers ───────────────────────────────────────────────────────────────────

const STYLE_META: Record<string, { label: string; color: string; bg: string }> =
  {
    shitpost: {
      label: "shitpost",
      color: "#f97316",
      bg: "rgba(249,115,22,0.15)",
    },
    alpha: { label: "alpha", color: "#22c55e", bg: "rgba(34,197,94,0.15)" },
    "scam-alert": {
      label: "scam-alert",
      color: "#ef4444",
      bg: "rgba(239,68,68,0.15)",
    },
    community: {
      label: "community",
      color: "#0052ff",
      bg: "rgba(0,82,255,0.15)",
    },
  };

function relativeTime(iso: string): string {
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return "syncing";
  const diff = Date.now() - time;
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function StatusDot({ status }: { status: StatusResponse["mode"] | undefined }) {
  if (!status)
    return (
      <span
        className="w-2 h-2 rounded-full bg-gray-500 inline-block mr-2"
        style={{ flexShrink: 0 }}
      />
    );
  const colors: Record<string, string> = {
    active: "#22c55e",
    "dry-run": "#f97316",
    offline: "#ef4444",
  };
  return (
    <span
      className="w-2 h-2 rounded-full inline-block mr-2 animate-pulse"
      style={{ background: colors[status] ?? "#888", flexShrink: 0 }}
    />
  );
}

function visualMediaLabel(
  mode: StatusResponse["visualMedia"]["mode"] | undefined,
): string {
  const labels: Record<string, string> = {
    disabled: "Disabled",
    planned: "Planned",
    ready: "Ready",
    generated: "Generated",
    degraded: "Degraded",
  };

  return mode ? (labels[mode] ?? mode) : "Syncing";
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function SocialPage() {
  const [feed, setFeed] = useState<FeedResponse | null>(null);
  const [engineStatus, setEngineStatus] = useState<StatusResponse | null>(null);
  const [socialProof, setSocialProof] = useState<ProofResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [feedRes, statusRes, proofRes] = await Promise.all([
          fetch("/api/social/feed"),
          fetch("/api/social/status"),
          fetch("/api/social/proof"),
        ]);
        if (feedRes.ok) setFeed(await feedRes.json());
        if (statusRes.ok) setEngineStatus(await statusRes.json());
        if (proofRes.ok) setSocialProof(await proofRes.json());
      } catch {
        // silently handle fetch errors
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const posts = feed?.posts ?? [];
  const stats = feed?.stats;

  // Posts-today count (last 24h) comes from the status endpoint
  const postsToday = engineStatus?.postCount24h ?? 0;

  // Most popular style
  const styleCounts: Record<string, number> = {};
  for (const p of posts) {
    const style = p.style ?? "community";
    styleCounts[style] = (styleCounts[style] ?? 0) + 1;
  }
  const topStyle =
    Object.entries(styleCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—";

  return (
    <main className="min-h-screen text-white" style={{ background: "#030305" }}>
      <NavBar />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-28 pb-20">
        {/* ── Header ── */}
        <div className="mb-10">
          <h1 className="text-4xl font-black mb-2 tracking-tight">
            📡 D0xed Dev — Social Feed
          </h1>
          <p className="text-white/50 text-base">
            What the based agent is saying to the world
          </p>
        </div>

        {/* ── Status Bar ── */}
        <div
          className="rounded-2xl p-5 mb-8 flex flex-wrap gap-6 items-center"
          style={{
            background: "rgba(255,255,255,0.04)",
            border: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <div className="flex items-center gap-2">
            <StatusDot status={engineStatus?.mode} />
            <span className="font-semibold text-sm">
              {engineStatus?.mode
                ? engineStatus.mode === "active"
                  ? "Live Posting"
                  : engineStatus.mode === "dry-run"
                    ? "Dry Run Mode"
                    : "Offline"
                : "Loading…"}
            </span>
          </div>
          {engineStatus?.lastPost && (
            <div className="text-sm text-white/50">
              Last post:{" "}
              <span className="text-white/80">
                {relativeTime(engineStatus.lastPost)}
              </span>
            </div>
          )}
          {stats?.nextPostIn && (
            <div className="text-sm text-white/50">
              Next post in:{" "}
              <span className="text-white/80">{stats.nextPostIn}</span>
            </div>
          )}
          {engineStatus && (
            <div className="text-sm text-white/50">
              Interval:{" "}
              <span className="text-white/80">
                {engineStatus.schedulerInterval}m
              </span>
            </div>
          )}
        </div>

        {engineStatus?.status === "degraded" && (
          <div className="rounded-2xl border border-orange-400/20 bg-orange-400/10 p-4 mb-8 text-sm text-orange-100">
            Social cockpit is in degraded-safe mode:{" "}
            {engineStatus.message ?? "local receipts are syncing."}
          </div>
        )}

        {/* ── Post Stats Grid ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-10">
          {[
            { label: "Total Posts", value: stats?.totalPosted ?? "—" },
            { label: "Posts Today", value: postsToday },
            {
              label: "Visuals 24h",
              value: engineStatus?.visualMedia?.receiptCount24h ?? 0,
            },
            {
              label: "Mode",
              value:
                engineStatus?.mode === "offline"
                  ? "Offline"
                  : stats?.dryRunMode
                    ? "Dry Run"
                    : "Live",
            },
            { label: "Top Style", value: topStyle },
          ].map((s) => (
            <div
              key={s.label}
              className="rounded-xl p-4 text-center"
              style={{
                background: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(255,255,255,0.08)",
              }}
            >
              <div className="text-2xl font-black text-white mb-1">
                {String(s.value)}
              </div>
              <div className="text-[11px] text-white/40 uppercase tracking-widest">
                {s.label}
              </div>
            </div>
          ))}
        </div>

        {/* ── Visual Media Safety Status ── */}
        <div
          className="rounded-2xl p-5 mb-10"
          style={{
            background:
              "linear-gradient(135deg, rgba(0,82,255,0.16), rgba(255,255,255,0.035))",
            border: "1px solid rgba(0,82,255,0.22)",
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-widest text-blue-200/80 mb-2">
                Visual Media Readiness
              </h2>
              <p className="text-sm text-white/55 max-w-2xl leading-relaxed">
                Public-safe visual lane status from sanitized receipts only — no
                asset URLs, local paths, prompts, hashes, or provider secrets
                are exposed here.
              </p>
            </div>
            <div className="text-right">
              <div className="text-2xl font-black text-white">
                {visualMediaLabel(engineStatus?.visualMedia?.mode)}
              </div>
              <div className="text-[11px] uppercase tracking-widest text-white/35">
                mode
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5 text-sm">
            <div className="rounded-xl border border-white/10 bg-black/20 p-3">
              <div className="text-white/35 text-[11px] uppercase tracking-widest mb-1">
                visuals24h
              </div>
              <div className="text-white font-bold">
                {engineStatus?.visualMedia?.receiptCount24h ?? 0}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/20 p-3">
              <div className="text-white/35 text-[11px] uppercase tracking-widest mb-1">
                Provider calls
              </div>
              <div className="text-white font-bold">
                {engineStatus?.visualMedia?.providerCallsEnabled ? "on" : "off"}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/20 p-3">
              <div className="text-white/35 text-[11px] uppercase tracking-widest mb-1">
                Upload
              </div>
              <div className="text-white font-bold">
                {engineStatus?.visualMedia?.uploadEnabled ? "on" : "off"}
              </div>
            </div>
          </div>
        </div>

        {/* ── Public Proof Ledger ── */}
        <div
          className="rounded-2xl p-5 mb-10"
          data-social-proof="public-ledger"
          style={{
            background:
              "linear-gradient(135deg, rgba(34,197,94,0.12), rgba(0,82,255,0.08), rgba(255,255,255,0.035))",
            border: "1px solid rgba(34,197,94,0.18)",
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-widest text-emerald-200/80 mb-2">
                Public Proof Ledger
              </h2>
              <p className="text-sm text-white/55 max-w-2xl leading-relaxed">
                Receipt-first social autonomy: human review counts, media
                grounding backlog, bounded live-window stops, and public-safe
                proof cards. No prompts, local paths, asset URLs, private queue
                notes, or admin secrets leave this surface.
              </p>
            </div>
            <div className="text-right">
              <div className="text-2xl font-black text-white">
                {socialProof?.queue.pending ?? engineStatus?.mentionCount24h ?? 0}
              </div>
              <div className="text-[11px] uppercase tracking-widest text-white/35">
                pending review
              </div>
            </div>
          </div>

          <div
            className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3"
            data-social-proof-review-posture="true"
          >
            {[
              {
                label: "Human review",
                value: socialProof?.queue.humanReview ?? 0,
                detail: "Context-rich replies waiting for operator approval.",
                hook: "human-review",
              },
              {
                label: "Link gates",
                value: socialProof?.queue.linkAnalysisRequired ?? 0,
                detail: "External links stay blocked until provenance is checked.",
                hook: "link-gates",
              },
              {
                label: "Media grounding",
                value: socialProof?.queue.mediaReview ?? 0,
                detail: "GIFs, images, and videos need visual context first.",
                hook: "media-grounding",
              },
            ].map((item) => (
              <div
                key={item.hook}
                className="rounded-xl border border-emerald-300/10 bg-emerald-300/[0.04] p-3"
                data-social-proof-review-chip={item.hook}
              >
                <div className="text-[10px] uppercase tracking-widest text-emerald-100/45">
                  {item.label}
                </div>
                <div className="mt-1 text-2xl font-black text-white">
                  {item.value}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-white/45">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(socialProof?.proofCards ?? [
              {
                id: "human-review" as const,
                label: "Human review queue",
                value: "syncing",
                detail: "Public-safe queue receipts are syncing from the social engine.",
              },
              {
                id: "media-grounding" as const,
                label: "Media grounding",
                value: "syncing",
                detail: "Opaque GIFs/images/videos stay queued until visual context exists.",
              },
              {
                id: "bounded-live" as const,
                label: "Bounded live windows",
                value: "syncing",
                detail: "Live autonomy windows are bounded and recap-first before expansion.",
              },
              {
                id: "receipts" as const,
                label: "Receipts over promises",
                value: "syncing",
                detail: "Only sanitized proof counts and posture are exposed publicly.",
              },
            ]).map((card) => (
              <div
                key={card.id}
                className="rounded-xl border border-white/10 bg-black/20 p-4"
                data-social-proof-card={card.id}
              >
                <div className="text-[11px] uppercase tracking-widest text-white/35 mb-2">
                  {card.label}
                </div>
                <div className="text-xl font-black text-white mb-2">
                  {card.value}
                </div>
                <p className="text-xs text-white/50 leading-relaxed">
                  {card.detail}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* ── Content Calendar strip ── */}
        <div
          className="rounded-2xl p-5 mb-10"
          style={{
            background: "rgba(255,255,255,0.04)",
            border: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <h2 className="text-sm font-bold uppercase tracking-widest text-white/40 mb-4">
            Topic Rotation
          </h2>
          <div className="flex flex-wrap gap-2 text-xs">
            {[
              { topic: "Base L2 growth", style: "community" },
              { topic: "On-chain AI agents", style: "alpha" },
              { topic: "Building in public", style: "shitpost" },
              { topic: "Aerodrome tokenomics", style: "alpha" },
              { topic: "Rug patterns", style: "scam-alert" },
              { topic: "x402 micropayments", style: "alpha" },
              { topic: "GM builders", style: "community" },
              { topic: "TypeScript on Base", style: "shitpost" },
              { topic: "Base TVL milestones", style: "alpha" },
              { topic: "Scam detection AI", style: "community" },
            ].map((t) => {
              const meta = STYLE_META[t.style] ?? STYLE_META.community;
              return (
                <span
                  key={t.topic}
                  className="px-2 py-1 rounded-md"
                  style={{ background: meta.bg, color: meta.color }}
                >
                  {t.topic}
                </span>
              );
            })}
          </div>
        </div>

        {/* ── Recent Posts Feed ── */}
        <h2 className="text-xl font-black mb-5">Recent Posts</h2>

        {loading && <div className="text-white/40 text-sm">Loading posts…</div>}

        {!loading && posts.length === 0 && (
          <div
            className="rounded-2xl p-8 text-center text-white/40"
            style={{
              background: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.06)",
            }}
          >
            <div className="text-4xl mb-3">📭</div>
            <p className="text-sm">No posts yet — engine is warming up.</p>
          </div>
        )}

        <div className="flex flex-col gap-4">
          {posts.map((post) => {
            const meta =
              STYLE_META[post.style ?? "community"] ?? STYLE_META.community;
            return (
              <div
                key={post.id ?? post.postedAt ?? post.text ?? "post"}
                className="rounded-2xl p-5"
                style={{
                  background: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(255,255,255,0.08)",
                }}
              >
                {/* Style badge + topic */}
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <span
                    className="text-[11px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider"
                    style={{ background: meta.bg, color: meta.color }}
                  >
                    {meta.label}
                  </span>
                  <span className="text-[11px] text-white/40">
                    {post.topic}
                  </span>
                  {post.dryRun && (
                    <span className="text-[11px] text-white/30 ml-auto">
                      dry run
                    </span>
                  )}
                </div>

                {/* Tweet text */}
                <p className="text-sm text-white/90 leading-relaxed mb-3">
                  {post.text}
                </p>

                {/* Footer */}
                <div className="flex flex-wrap items-center gap-4 text-[11px] text-white/35">
                  <span>{relativeTime(post.postedAt ?? "")}</span>
                  {post.engagement && (
                    <>
                      <span>❤️ {post.engagement.likes}</span>
                      <span>🔁 {post.engagement.retweets}</span>
                      <span>💬 {post.engagement.replies}</span>
                    </>
                  )}
                  {!post.dryRun && (
                    <a
                      href={`https://x.com/${TWITTER_HANDLE}/status/${post.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-auto text-blue-400 hover:text-blue-300 transition"
                    >
                      View on X →
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* ── Back link ── */}
        <div className="mt-12 text-center">
          <Link
            href="/"
            className="text-white/40 text-sm hover:text-white transition"
          >
            ← Back to Hub
          </Link>
        </div>
      </div>
    </main>
  );
}
