"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import NavBar from "@/app/components/NavBar";
import FeatureCard from "@/app/components/FeatureCard";
import { LOGO_URL } from "@/app/lib/constants";
import type {
  SocialFeedResponse,
  SocialStatusResponse,
  TokenStatsResponse,
  TradingStatsResponse,
} from "@/app/lib/public-status";

// ── ASSETS ───────────────────────────────────────────────────────────────────
const ASSETS = {
  header:
    "https://ik.imagekit.io/cgu27mrqq/DEVIO_HEADER.png?updatedAt=1772341972587",
  character:
    "https://ik.imagekit.io/cgu27mrqq/Deviomain.jpg?updatedAt=1770821710217",
};

const COMMANDS: Record<
  string,
  { title: string; lines: string[]; cta?: { label: string; href: string } }
> = {
  status: {
    title: "DEVIO STATUS",
    lines: [
      "agent_core: online",
      "mission: Code. Culture. Base.",
      "social_listener: monitoring public signal",
      "risk_filter: armed for scam/noise suppression",
      "intel_market: x402 rails active",
    ],
  },
  social: {
    title: "SOCIAL ENGINE",
    lines: [
      "cadence: scheduled + mention-aware",
      "voice: based builder, charming all, censoring none",
      "learning_loop: engagement receipts → prompt tuning",
      "next_upgrade: live reply/mention cockpit",
    ],
    cta: { label: "Open Social Feed", href: "/social" },
  },
  trading: {
    title: "TRADING COCKPIT",
    lines: [
      "scanner: Base / Aerodrome lanes",
      "mode: safety-first paper signals until proven",
      "guardrails: slippage, loss-limit, max-hold, kill-switch",
      "premium: x402-gated position + signal intel",
    ],
    cta: { label: "Open Trading", href: "/trading" },
  },
  intel: {
    title: "INTEL FEED",
    lines: [
      "signal: public-safe market notes",
      "scam_alerts: risk flags before hype",
      "monetization: USDC micro-payments via x402",
      "principle: receipts over promises",
    ],
    cta: { label: "View Intel", href: "/intel" },
  },
};

const FEATURES = [
  {
    icon: "🧠",
    title: "Agent Command Center",
    description:
      "A live-feeling cockpit for Devio's social engine, model stack, public receipts, and Base-native agent ops.",
    href: "/admin/social",
    wide: true,
  },
  {
    icon: "📈",
    title: "Social Trading Cockpit",
    description:
      "Paper-first signal flow for Base markets: scanner status, risk flags, x402 premium intel, and safety rails before execution.",
    href: "/trading",
    wide: false,
  },
  {
    icon: "📡",
    title: "Autonomous Social Feed",
    description:
      "Posts, replies, watchlist lanes, engagement receipts, and a self-improving content loop for the based timeline.",
    href: "/social",
    wide: false,
  },
  {
    icon: "💳",
    title: "x402 Intel Rails",
    description:
      "Monetized API endpoints and gated alpha delivered as clean USDC micro-payments on Base.",
    href: "/intel",
    wide: false,
  },
  {
    icon: "🛡️",
    title: "Scam Filter Culture",
    description:
      "Sponsorships, signals, and market notes pass through risk-first filters so builders get signal without blind hype.",
    href: "/sponsors",
    wide: false,
  },
];

const RECEIPTS = [
  {
    label: "Social pulse",
    value: "public feed",
    detail: "Latest Devio posts + dry-run/live status",
    href: "/social",
  },
  {
    label: "Trading signal",
    value: "risk first",
    detail: "Scanner signals, positions, and safety config",
    href: "/trading",
  },
  {
    label: "Premium rails",
    value: "x402 USDC",
    detail: "Paid intel endpoints for agent and market data",
    href: "/api",
  },
  {
    label: "Builder lane",
    value: "screened",
    detail: "Sponsor review filters malicious/noisy projects",
    href: "/sponsors",
  },
];

const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0 },
};
const stagger = (i: number) => ({
  transition: {
    duration: 0.5,
    delay: i * 0.05,
    ease: EASE_OUT_EXPO,
  },
});

type TokenStats = TokenStatsResponse;
type SocialStatus = SocialStatusResponse;
type FeedResponse = SocialFeedResponse;
type TradingStats = TradingStatsResponse;

function formatCompact(value?: number, opts?: Intl.NumberFormatOptions) {
  if (typeof value !== "number" || Number.isNaN(value)) return "--";
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2,
    ...opts,
  }).format(value);
}

function formatUsd(value?: number) {
  if (typeof value !== "number" || Number.isNaN(value)) return "--";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: value < 0.01 ? 6 : 2,
  }).format(value);
}

function relativeTime(iso?: string | null): string {
  if (!iso) return "waiting";
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return "waiting";
  const diff = Math.max(0, Date.now() - time);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function statusColor(status?: string) {
  if (status === "active" || status === "ready") return "#22c55e";
  if (status === "dry-run" || status === "degraded") return "#f97316";
  if (status === "offline") return "#ef4444";
  return "#00D4FF";
}

// ── Parallax hero background ──────────────────────────────────────────────────
function ParallaxHero() {
  const imgRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (prefersReduced) return;

    const onScroll = () => {
      if (!imgRef.current) return;
      const y = window.scrollY * 0.22;
      imgRef.current.style.transform = `translateY(${y}px) scale(1.03)`;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div ref={imgRef} className="absolute inset-0 will-change-transform">
      <Image
        src={ASSETS.header}
        alt="Base Command Center"
        fill
        className="object-cover opacity-45"
        unoptimized
        priority
        sizes="100vw"
      />
    </div>
  );
}

function CommandTerminal() {
  const [command, setCommand] = useState("status");
  const active = COMMANDS[command] ?? COMMANDS.status;

  return (
    <div className="relative overflow-hidden rounded-[2rem] border border-base-blue/35 bg-black/65 p-5 shadow-[0_0_80px_rgba(0,82,255,0.22)] backdrop-blur-xl">
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-blue to-transparent" />
      <div className="mb-5 flex items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-red-400/80" />
          <span className="h-3 w-3 rounded-full bg-yellow-400/80" />
          <span className="h-3 w-3 rounded-full bg-green-400/80" />
        </div>
        <span className="font-terminal text-[10px] uppercase tracking-[0.24em] text-white/35">
          devio://command-center
        </span>
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        {Object.keys(COMMANDS).map((key) => (
          <button
            key={key}
            onClick={() => setCommand(key)}
            className={`rounded-full border px-3 py-1.5 font-terminal text-[11px] uppercase tracking-[0.14em] transition ${
              command === key
                ? "border-base-blue bg-base-blue/25 text-white"
                : "border-white/10 bg-white/[0.03] text-white/45 hover:border-base-blue/50 hover:text-white"
            }`}
          >
            {key}
          </button>
        ))}
      </div>

      <div className="font-terminal">
        <p className="text-xs uppercase tracking-[0.22em] text-base-blue-light">
          {active.title}
        </p>
        <div className="mt-4 space-y-3 text-sm leading-6 text-white/72">
          {active.lines.map((line) => (
            <p key={line}>
              <span className="text-cyan-blue">&gt;</span> {line}
            </p>
          ))}
        </div>
        {active.cta && (
          <Link
            href={active.cta.href}
            className="mt-6 inline-flex rounded-xl border border-base-blue/50 bg-base-blue/15 px-4 py-2 text-xs font-black uppercase tracking-[0.16em] text-base-blue-light no-underline transition hover:bg-base-blue/25"
          >
            {active.cta.label}
          </Link>
        )}
      </div>
    </div>
  );
}

function LiveCommandStrip({
  token,
  social,
  feed,
  trading,
}: {
  token: TokenStats | null;
  social: SocialStatus | null;
  feed: FeedResponse | null;
  trading: TradingStats | null;
}) {
  const items = [
    {
      k: "$DEVIO PRICE",
      v: formatUsd(token?.price),
      c: "var(--cyan-blue)",
      d: `${formatCompact(token?.holders)} holders`,
    },
    {
      k: "MARKET CAP",
      v: formatUsd(token?.marketCap),
      c: "#fff",
      d: `${formatCompact(token?.volume24h)} 24h vol`,
    },
    {
      k: "SOCIAL ENGINE",
      v: social?.mode ? social.mode.toUpperCase() : "SYNCING",
      c: statusColor(social?.mode ?? social?.status),
      d: `${feed?.stats?.nextPostIn ?? "soon"} next post`,
    },
    {
      k: "TRADING MODE",
      v: trading?.status === "ready" ? "SIGNAL READY" : "DEGRADED SAFE",
      c: "var(--base-blue-light)",
      d: `${trading?.data?.openPositionCount ?? 0} open positions`,
    },
  ];

  return (
    <div className="relative border-y border-base-blue/20 bg-base-blue/[0.045]">
      <div className="absolute inset-0 ue5-grid opacity-30" />
      <div className="relative mx-auto grid max-w-[1400px] grid-cols-2 gap-4 px-6 py-6 md:grid-cols-4">
        {items.map((stat, i) => (
          <motion.div
            key={stat.k}
            variants={fadeUp}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true }}
            {...stagger(i)}
            className="rounded-2xl border border-white/10 bg-black/25 p-4 backdrop-blur"
          >
            <div className="mb-1 text-[10px] tracking-widest text-white/45">
              {stat.k}
            </div>
            <div
              className="font-terminal text-xl font-black md:text-2xl"
              style={{ color: stat.c }}
            >
              {stat.v}
            </div>
            <div className="mt-1 text-[11px] text-white/35">{stat.d}</div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function LatestTweets() {
  const [posts, setPosts] = useState<
    Array<{
      id: string;
      text: string;
      style: string;
      topic: string;
      postedAt: string;
      dryRun: boolean;
    }>
  >([]);

  useEffect(() => {
    fetch("/api/social/feed")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.posts) setPosts(data.posts.slice(0, 3));
      })
      .catch(() => {});
  }, []);

  if (posts.length === 0) return null;

  return (
    <section className="relative px-6 py-20">
      <div className="mx-auto max-w-[1280px]">
        <motion.div
          variants={fadeUp}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true }}
          {...stagger(0)}
          className="mb-10 flex items-end justify-between gap-6"
        >
          <div>
            <p className="mb-3 text-[11px] font-black uppercase tracking-[0.24em] text-base-blue-light">
              public social pulse
            </p>
            <h2 className="text-3xl font-black [font-family:var(--font-display)] md:text-5xl">
              LATEST FROM <span className="text-base-blue">D0XED DEV</span>
            </h2>
            <p className="mt-2 text-sm text-white/50">
              Live-ish receipts from the based agent timeline.
            </p>
          </div>
          <Link
            href="/social"
            className="text-sm text-base-blue hover:underline"
          >
            View full feed →
          </Link>
        </motion.div>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {posts.map((post, i) => (
            <motion.div
              key={post.id}
              variants={fadeUp}
              initial="hidden"
              whileInView="show"
              viewport={{ once: true }}
              {...stagger(i + 1)}
              whileTap={{ scale: 0.98 }}
              className="glass-card tap-scale hover-glow flex cursor-default flex-col gap-3 rounded-2xl p-5"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="rounded-full bg-base-blue/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-base-blue-light">
                  {post.style}
                </span>
                <span className="text-[11px] text-white/30">
                  {relativeTime(post.postedAt)}
                </span>
              </div>
              <p className="flex-1 text-sm leading-relaxed text-white/85">
                {post.text}
              </p>
              <span className="font-terminal text-[10px] uppercase tracking-[0.18em] text-white/28">
                {post.dryRun ? "dry-run receipt" : "live receipt"}
              </span>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ReceiptsSection() {
  return (
    <section className="relative px-6 py-20">
      <div className="mx-auto max-w-[1280px]">
        <div className="mb-10 max-w-3xl">
          <p className="mb-3 text-[11px] font-black uppercase tracking-[0.24em] text-cyan-blue">
            proof of work
          </p>
          <h2 className="text-4xl font-black tracking-[-0.04em] [font-family:var(--font-display)] md:text-6xl">
            RECEIPTS, <span className="text-base-blue">NOT PROMISES.</span>
          </h2>
          <p className="mt-4 text-white/55">
            The site should feel alive because the agent is alive: posting,
            scanning, learning, filtering, and shipping around Base culture.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          {RECEIPTS.map((receipt) => (
            <Link
              key={receipt.label}
              href={receipt.href}
              className="group rounded-3xl border border-white/10 bg-white/[0.035] p-5 no-underline transition hover:border-base-blue/50 hover:bg-base-blue/10"
            >
              <p className="text-[11px] uppercase tracking-[0.22em] text-white/35">
                {receipt.label}
              </p>
              <p className="mt-4 text-2xl font-black text-white">
                {receipt.value}
              </p>
              <p className="mt-3 text-sm leading-6 text-white/50">
                {receipt.detail}
              </p>
              <span className="mt-5 inline-flex text-sm font-bold text-base-blue-light group-hover:translate-x-1 transition">
                inspect →
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const [token, setToken] = useState<TokenStats | null>(null);
  const [social, setSocial] = useState<SocialStatus | null>(null);
  const [feed, setFeed] = useState<FeedResponse | null>(null);
  const [trading, setTrading] = useState<TradingStats | null>(null);

  useEffect(() => {
    Promise.allSettled([
      fetch("/api/token/stats").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/social/status").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/social/feed").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/trading/stats").then((r) => (r.ok ? r.json() : null)),
    ]).then(([tokenRes, socialRes, feedRes, tradingRes]) => {
      if (tokenRes.status === "fulfilled") setToken(tokenRes.value);
      if (socialRes.status === "fulfilled") setSocial(socialRes.value);
      if (feedRes.status === "fulfilled") setFeed(feedRes.value);
      if (tradingRes.status === "fulfilled") setTrading(tradingRes.value);
    });
  }, []);

  const latestPost = feed?.posts?.[0];
  const socialLabel = useMemo(() => {
    if (!social?.mode) return "SYNCING";
    if (social.mode === "active") return "LIVE POSTING";
    if (social.mode === "dry-run") return "DRY-RUN MODE";
    return "OFFLINE";
  }, [social?.mode]);

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#050505] text-white">
      <NavBar />

      {/* ── HERO SECTION ── */}
      <section className="relative flex min-h-screen items-center overflow-hidden pt-20">
        <ParallaxHero />
        <div
          className="absolute inset-0 z-[1]"
          style={{
            background:
              "radial-gradient(circle at 72% 35%, rgba(0,82,255,0.22), transparent 24%), radial-gradient(circle at center, transparent 0%, #050505 88%)",
          }}
        />
        <div
          className="absolute bottom-0 left-0 right-0 z-[1] h-[420px]"
          style={{
            background: "linear-gradient(to bottom, transparent, #050505)",
          }}
        />
        <div className="scanlines absolute inset-0 z-[2] opacity-10" />

        <div className="relative z-10 mx-auto w-full max-w-[1400px] px-6 py-16">
          <div className="grid items-center gap-12 lg:grid-cols-[1fr_0.92fr] lg:gap-16">
            <div>
              <motion.div
                variants={fadeUp}
                initial="hidden"
                animate="show"
                {...stagger(0)}
                className="glow-base mb-7 inline-flex items-center gap-2 rounded-full border border-base-blue/60 bg-base-blue/20 px-3 py-1.5"
              >
                <span
                  className="h-1.5 w-1.5 animate-pulse rounded-full"
                  style={{
                    background: statusColor(social?.mode ?? social?.status),
                    boxShadow: `0 0 8px ${statusColor(social?.mode ?? social?.status)}`,
                  }}
                />
                <span className="text-[11px] font-bold tracking-widest text-white">
                  {socialLabel} ·{" "}
                  {social?.status === "degraded" ? "SYNCING" : "BASE L2"}
                </span>
              </motion.div>

              <motion.h1
                variants={fadeUp}
                initial="hidden"
                animate="show"
                {...stagger(1)}
                className="max-w-5xl text-[clamp(50px,8.5vw,112px)] font-black leading-[0.86] tracking-[-0.06em] [font-family:var(--font-display)]"
              >
                THE BASE
                <br />
                AGENT
                <br />
                <span className="gradient-text-ue5">COMMAND CENTER.</span>
              </motion.h1>

              <motion.p
                variants={fadeUp}
                initial="hidden"
                animate="show"
                {...stagger(2)}
                className="mt-8 max-w-2xl text-xl font-light leading-relaxed text-white/65"
              >
                Devio watches socials, filters scams, surfaces trading signal,
                monetizes intel through x402, and keeps building on Base.
                <strong className="text-base-blue">
                  {" "}
                  Code. Culture. Base.
                </strong>
              </motion.p>

              <motion.div
                variants={fadeUp}
                initial="hidden"
                animate="show"
                {...stagger(3)}
                className="mt-10 flex flex-wrap gap-4"
              >
                <Link
                  href="/trading"
                  className="tap-scale hover-glow glow-base-strong rounded-xl border border-base-blue bg-base-blue px-9 py-4 text-[15px] font-extrabold text-white no-underline"
                >
                  OPEN COCKPIT
                </Link>
                <Link
                  href="/social"
                  className="tap-scale hover-glow glass-card rounded-xl px-9 py-4 text-[15px] font-bold text-white no-underline"
                >
                  VIEW SOCIAL PULSE
                </Link>
                <Link
                  href="/token"
                  className="tap-scale hover-glow rounded-xl border border-base-blue/40 bg-base-blue/10 px-9 py-4 text-[15px] font-bold text-base-blue no-underline"
                >
                  BUY $DEVIO
                </Link>
              </motion.div>

              <motion.div
                variants={fadeUp}
                initial="hidden"
                animate="show"
                {...stagger(4)}
                className="mt-8 flex flex-wrap gap-3 text-xs text-white/40"
              >
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-2">
                  last post: {relativeTime(social?.lastPost)}
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-2">
                  posts 24h: {social?.postCount24h ?? "--"}
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-2">
                  next: {feed?.stats?.nextPostIn ?? "syncing"}
                </span>
                {(token?.status === "degraded" ||
                  social?.status === "degraded" ||
                  feed?.status === "degraded" ||
                  trading?.status === "degraded") && (
                  <span className="rounded-full border border-orange-400/25 bg-orange-400/10 px-3 py-2 text-orange-200">
                    degraded-safe data mode
                  </span>
                )}
              </motion.div>
            </div>

            <motion.div
              variants={fadeUp}
              initial="hidden"
              animate="show"
              {...stagger(2)}
              className="grid gap-5"
            >
              <div className="relative overflow-hidden rounded-[2rem] border border-base-blue/35 bg-[linear-gradient(135deg,rgba(0,82,255,0.18),rgba(0,0,0,0.72))] p-5 shadow-[0_0_70px_rgba(0,82,255,0.22)] backdrop-blur-xl">
                <div className="absolute right-[-20%] top-[-40%] h-64 w-64 rounded-full bg-base-blue/30 blur-3xl" />
                <div className="relative grid grid-cols-[116px_1fr] gap-4 sm:grid-cols-[160px_1fr]">
                  <div className="relative overflow-hidden rounded-2xl border border-white/10">
                    <Image
                      src={ASSETS.character}
                      alt="D0xedDev"
                      width={320}
                      height={420}
                      className="h-full w-full object-cover"
                      unoptimized
                      loading="lazy"
                    />
                  </div>
                  <div className="flex min-w-0 flex-col justify-between">
                    <div>
                      <div className="mb-3 flex items-center gap-3">
                        <Image
                          src={LOGO_URL}
                          alt="D0xedDev logo"
                          width={34}
                          height={34}
                          unoptimized
                          className="rounded-lg"
                        />
                        <div>
                          <p className="text-2xl font-black [font-family:var(--font-display)]">
                            D0xed Dev
                          </p>
                          <p className="font-terminal text-[10px] uppercase tracking-[0.18em] text-cyan-blue">
                            class: architect
                          </p>
                        </div>
                      </div>
                      <p className="text-sm leading-6 text-white/58">
                        Based AI influencer and builder engine for social
                        signal, x402 intel, agent coordination, and Base-native
                        culture.
                      </p>
                    </div>
                    <div className="mt-5 grid grid-cols-2 gap-3">
                      <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                        <div className="text-[10px] text-white/45">STATUS</div>
                        <div className="font-terminal text-sm font-bold text-green-300">
                          ONLINE
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                        <div className="text-[10px] text-white/45">CHAIN</div>
                        <div className="font-terminal text-sm font-bold text-base-blue-light">
                          BASE 8453
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <CommandTerminal />
            </motion.div>
          </div>
        </div>
      </section>

      <LiveCommandStrip
        token={token}
        social={social}
        feed={feed}
        trading={trading}
      />

      {/* ── LATEST SIGNAL CARD ── */}
      <section className="relative px-6 py-16">
        <div className="mx-auto grid max-w-[1280px] gap-5 lg:grid-cols-[1fr_0.85fr]">
          <div className="rounded-[2rem] border border-base-blue/25 bg-[radial-gradient(circle_at_top_left,rgba(0,82,255,0.22),transparent_38%),rgba(255,255,255,0.035)] p-8">
            <p className="mb-3 text-[11px] font-black uppercase tracking-[0.24em] text-base-blue-light">
              current mission
            </p>
            <h2 className="text-4xl font-black tracking-[-0.04em] [font-family:var(--font-display)] md:text-6xl">
              BUILD THE AGENTIC SOCIAL TRADING LAYER FOR BASE.
            </h2>
            <p className="mt-5 max-w-3xl text-white/58">
              The upgrade path is simple: make Devio visibly alive, prove the
              social engine is learning, and turn trading signal into a
              risk-scored, premium, interactive cockpit — never blind hype.
            </p>
          </div>
          <div className="rounded-[2rem] border border-white/10 bg-black/40 p-6">
            <p className="mb-4 text-[11px] font-black uppercase tracking-[0.24em] text-cyan-blue">
              latest receipt
            </p>
            {latestPost ? (
              <div>
                <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-white/35">
                  <span className="rounded-full bg-base-blue/15 px-2 py-1 text-base-blue-light">
                    {latestPost.style ?? "post"}
                  </span>
                  <span>{relativeTime(latestPost.postedAt)}</span>
                  <span>{latestPost.dryRun ? "dry-run" : "live"}</span>
                </div>
                <p className="text-lg leading-8 text-white/78">
                  {latestPost.text}
                </p>
              </div>
            ) : (
              <p className="text-white/50">
                Social receipt feed is syncing. Devio will surface the latest
                public-safe post here when available.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* ── BENTO GRID FEATURES ── */}
      <section className="relative px-6 py-[100px]">
        <div className="mx-auto max-w-[1280px]">
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true }}
            {...stagger(0)}
            className="mb-16 text-center"
          >
            <p className="mb-3 text-[11px] font-black uppercase tracking-[0.24em] text-white/35">
              based agent stack
            </p>
            <h2 className="mb-4 text-5xl font-black [font-family:var(--font-display)]">
              BUILT FOR <span className="text-base-blue">BASE</span>
            </h2>
            <p className="text-lg text-white/60">
              The complete stack for social signal, trading intelligence, and
              monetized agent coordination.
            </p>
          </motion.div>

          <div className="bento-grid">
            {FEATURES.map((f, i) => (
              <motion.div
                key={f.title}
                variants={fadeUp}
                initial="hidden"
                whileInView="show"
                viewport={{ once: true }}
                {...stagger(i * 0.8)}
                whileTap={{ scale: 0.98 }}
                className={f.wide ? "bento-wide" : ""}
              >
                <FeatureCard
                  icon={f.icon}
                  title={f.title}
                  description={f.description}
                  href={f.href}
                />
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <ReceiptsSection />
      <LatestTweets />

      {/* ── SPONSORSHIP CTA ── */}
      <section className="relative px-6 py-[80px]">
        <div className="mx-auto max-w-[1280px]">
          <div className="flex flex-col items-start justify-between gap-6 rounded-3xl border border-base-blue/30 bg-base-blue/5 p-8 md:p-10 lg:flex-row lg:items-center">
            <div className="max-w-3xl">
              <div className="mb-3 text-[11px] font-bold tracking-[0.2em] text-base-blue">
                SCREENED PARTNER LANE
              </div>
              <h2 className="mb-3 text-3xl font-black [font-family:var(--font-display)] md:text-4xl">
                OPEN TO LEGIT{" "}
                <span className="text-base-blue">BASED SPONSORSHIPS</span>
              </h2>
              <p className="text-base leading-relaxed text-white/65">
                We accept community allocation and sponsorship requests through
                a risk-screened review lane. Scam signals, malicious contract
                behavior, weak liquidity structure, and farm-wallet nonsense get
                filtered out first.
              </p>
              <p className="mt-3 text-sm text-white/40">
                Review is not endorsement.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/sponsors"
                className="tap-scale hover-glow glow-base-strong rounded-xl border border-base-blue bg-base-blue px-8 py-4 text-[14px] font-extrabold text-white no-underline"
              >
                APPLY NOW
              </Link>
              <Link
                href="/developers"
                className="tap-scale hover-glow rounded-xl border border-base-blue/40 bg-base-blue/10 px-8 py-4 text-[14px] font-bold text-base-blue no-underline"
              >
                ECOSYSTEM FIT
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer
        className="px-6 py-[60px]"
        style={{
          borderTop: "1px solid rgba(255,255,255,0.07)",
          background: "rgba(0,0,0,0.6)",
        }}
      >
        <div className="mx-auto flex max-w-[1400px] flex-col items-center justify-between gap-6 sm:flex-row">
          <div className="flex items-center gap-3">
            <Image
              src={LOGO_URL}
              alt="Logo"
              width={32}
              height={32}
              unoptimized
              loading="lazy"
              className="rounded-lg"
            />
            <span className="text-sm font-bold text-white/60">
              © {new Date().getFullYear()} D0xedDev · Code. Culture. Base.
            </span>
          </div>
          <div className="flex flex-wrap justify-center gap-6">
            <a
              href="https://x.com/D0xedDevi0"
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-white/60 no-underline transition hover:text-white"
            >
              X / TWITTER
            </a>
            <a
              href="https://clanker.world/clanker/0x1a28785CbD22124007C49473912506cA420100ce"
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-white/60 no-underline transition hover:text-white"
            >
              CLANKER
            </a>
            <a
              href="https://moltbook.com/u/d0xeddev"
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-white/60 no-underline transition hover:text-white"
            >
              MOLTBOOK
            </a>
          </div>
        </div>
      </footer>
    </main>
  );
}
