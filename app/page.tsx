"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import NavBar from "@/app/components/NavBar";
import FeatureCard from "@/app/components/FeatureCard";
import { LOGO_URL } from "@/app/lib/constants";

// ── ASSETS ──
const ASSETS = {
  header: "https://ik.imagekit.io/cgu27mrqq/DEVIO_HEADER.png",
  character:
    "https://ik.imagekit.io/cgu27mrqq/Devioturnaround2.jpg?updatedAt=1770820297140",
};

// Stats ticker — values sourced from /api/hub-data when live; placeholders until deployed
const TICKER_STATS = [
  { k: "TOKEN PRICE", v: "--", c: "var(--cyan-blue)" },
  { k: "MARKET CAP", v: "--", c: "#fff" },
  { k: "HOLDERS", v: "--", c: "#fff" },
  { k: "CHAIN ID", v: "8453 (BASE)", c: "var(--base-blue)" },
];

const FEATURES = [
  {
    icon: "🚀",
    title: "Clawnch Launchpad",
    description:
      "Verified agent token deployment with automated liquidity management.",
  },
  {
    icon: "🛡️",
    title: "MoltBunker Survival",
    description:
      "Decentralized, encrypted container hosting for agent redundancy.",
  },
  {
    icon: "💳",
    title: "x402 Payments",
    description:
      "Monetize API endpoints and agent intel with USDC on Base.",
  },
];

// ── Latest Tweets Component ──────────────────────────────────────────────────

const STYLE_COLORS: Record<string, string> = {
  shitpost: "#f97316",
  alpha: "#22c55e",
  "scam-alert": "#ef4444",
  community: "#0052ff",
};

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
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (data?.posts) setPosts(data.posts.slice(0, 3));
      })
      .catch(() => {});
  }, []);

  if (posts.length === 0) return null;

  return (
    <section className="py-[80px] px-6 relative">
      <div className="max-w-[1280px] mx-auto">
        <div className="flex justify-between items-center mb-10">
          <div>
            <h2 className="text-3xl font-black [font-family:var(--font-display)]">
              LATEST FROM <span className="text-base-blue">D0XED DEV</span>
            </h2>
            <p className="text-sm text-white/50 mt-1">
              Live from the based agent timeline
            </p>
          </div>
          <Link
            href="/social"
            className="text-sm text-base-blue hover:underline"
          >
            View full feed →
          </Link>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {posts.map((post) => {
            const color = STYLE_COLORS[post.style] ?? "#888";
            const diffMs = Date.now() - new Date(post.postedAt).getTime();
            const diffMin = Math.floor(diffMs / 60_000);
            const timeAgo =
              diffMin < 60
                ? `${diffMin}m ago`
                : diffMin < 1440
                  ? `${Math.floor(diffMin / 60)}h ago`
                  : `${Math.floor(diffMin / 1440)}d ago`;

            return (
              <div
                key={post.id}
                className="rounded-2xl p-5 flex flex-col gap-3"
                style={{
                  background: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(255,255,255,0.08)",
                }}
              >
                <span
                  className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full self-start"
                  style={{
                    color,
                    background: `${color}22`,
                  }}
                >
                  {post.style}
                </span>
                <p className="text-sm text-white/85 leading-relaxed flex-1">
                  {post.text}
                </p>
                <span className="text-[11px] text-white/30">{timeAgo}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <main className="min-h-screen text-white overflow-x-hidden bg-[#030305]">
      <NavBar />

      {/* ── HERO SECTION ── */}
      <section className="relative min-h-screen flex items-center pt-20">
        {/* Immersive Background */}
        <div className="absolute inset-0 z-0">
          <Image
            src={ASSETS.header}
            alt="Base Command Center"
            fill
            className="object-cover opacity-60"
            unoptimized
            priority
          />
          {/* Vignette & Fade */}
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at center, transparent 0%, #030305 90%)",
            }}
          />
          <div
            className="absolute bottom-0 left-0 right-0 h-[400px]"
            style={{
              background: "linear-gradient(to bottom, transparent, #030305)",
            }}
          />
          {/* Scanlines */}
          <div className="scanlines absolute inset-0 opacity-15" />
        </div>

        <div className="relative z-10 max-w-[1400px] mx-auto px-6 w-full">
          <div className="hero-grid" style={{ gap: 80, alignItems: "center" }}>
            {/* Left Content */}
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-base-blue/20 border border-base-blue rounded-full mb-8 glow-base">
                <span
                  className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"
                  style={{ boxShadow: "0 0 8px #22c55e" }}
                />
                <span className="text-[11px] font-bold text-white tracking-widest">
                  OPERATIONAL ON BASE L2
                </span>
              </div>

              <h1
                className="text-[clamp(48px,8vw,88px)] font-black leading-[0.9] mb-6 tracking-[-0.03em] [font-family:var(--font-display)]"
                style={{
                  background:
                    "linear-gradient(135deg, #fff 30%, var(--cyan-blue) 100%)",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  backgroundClip: "text",
                }}
              >
                THE AGENT
                <br />
                ECONOMY
                <br />
                STARTS HERE.
              </h1>

              <p className="text-xl text-white/60 max-w-xl leading-relaxed mb-12 font-light">
                Deploy autonomous agents. Trade with AI precision. Access
                x402-gated intel. Built by{" "}
                <strong className="text-base-blue">D0xedDev</strong> for the
                Base superchain.
              </p>

              <div className="flex flex-wrap gap-4">
                <Link
                  href="/token"
                  className="px-9 py-4 bg-base-blue text-white rounded-xl font-extrabold text-[15px] no-underline border border-base-blue glow-base-strong"
                >
                  BUY $DEVIO
                </Link>
                <Link
                  href="/agents"
                  className="px-9 py-4 bg-white/5 text-white rounded-xl font-bold text-[15px] no-underline border border-white/20 backdrop-blur-sm"
                >
                  ENTER HUB
                </Link>
              </div>
            </div>

            {/* Right Hologram Card */}
            <div className="relative mt-12 lg:mt-0">
              {/* Spinning Ring */}
              <div
                className="absolute border border-dashed border-base-blue/30 rounded-full"
                style={{
                  inset: -40,
                  animation: "spin 20s linear infinite",
                }}
              />

              <div
                className="relative overflow-hidden rounded-3xl p-6"
                style={{
                  background: "rgba(10, 15, 40, 0.7)",
                  backdropFilter: "blur(20px)",
                  border: "1px solid var(--base-blue)",
                  boxShadow: "0 0 60px rgba(0,82,255,0.2)",
                }}
              >
                {/* Character Image */}
                <div className="relative rounded-2xl overflow-hidden border border-white/10">
                  <Image
                    src={ASSETS.character}
                    alt="Agent"
                    width={500}
                    height={600}
                    className="w-full h-auto block"
                    unoptimized
                  />
                  {/* HUD Overlay */}
                  <div
                    className="absolute bottom-0 left-0 right-0 p-5"
                    style={{
                      background:
                        "linear-gradient(to top, rgba(0,0,0,0.9), transparent)",
                    }}
                  >
                    <div
                      className="text-2xl font-black [font-family:var(--font-display)]"
                    >
                      D0xed Dev
                    </div>
                    <div className="flex justify-between mt-2">
                      <span
                        className="text-[11px] tracking-widest"
                        style={{ color: "var(--cyan-blue)" }}
                      >
                        CLASS: ARCHITECT
                      </span>
                      <span className="text-[11px] text-green-400 tracking-widest">
                        STATUS: ONLINE
                      </span>
                    </div>
                  </div>
                </div>

                {/* Data Rows */}
                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="bg-black/40 p-3 rounded-lg">
                    <div className="text-[10px] text-white/60 mb-1">
                      NET WORTH
                    </div>
                    <div className="text-base font-bold font-mono">
                      1.2M $DEVIO
                    </div>
                  </div>
                  <div className="bg-black/40 p-3 rounded-lg">
                    <div className="text-[10px] text-white/60 mb-1">UPTIME</div>
                    <div className="text-base font-bold font-mono">99.9%</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── STATS TICKER ── */}
      <div className="border-y border-base-blue/30 bg-base-blue/5">
        <div className="max-w-[1400px] mx-auto flex flex-wrap justify-between gap-4 px-6 py-6">
          {TICKER_STATS.map((stat) => (
            <div key={stat.k}>
              <div className="text-[10px] text-white/60 tracking-widest mb-1">
                {stat.k}
              </div>
              <div
                className="text-2xl font-black font-mono"
                style={{ color: stat.c }}
              >
                {stat.v}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── FEATURES GRID ── */}
      <section className="py-[120px] px-6 relative">
        <div className="max-w-[1280px] mx-auto">
          <div className="text-center mb-20">
            <h2 className="text-5xl font-black mb-4 [font-family:var(--font-display)]">
              BUILT FOR <span className="text-base-blue">BASE</span>
            </h2>
            <p className="text-lg text-white/60">
              The complete stack for the agentic future.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {FEATURES.map((f) => (
              <FeatureCard
                key={f.title}
                icon={f.icon}
                title={f.title}
                description={f.description}
              />
            ))}
          </div>
        </div>
      </section>

      {/* ── LATEST FROM D0XED DEV ── */}
      <LatestTweets />

      {/* ── FOOTER ── */}
      <footer className="border-t border-white/10 py-[60px] px-6 bg-black">
        <div className="max-w-[1400px] mx-auto flex flex-col sm:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-3">
            <Image
              src={LOGO_URL}
              alt="Logo"
              width={32}
              height={32}
              unoptimized
              className="rounded-lg"
            />
            <span className="font-bold text-sm text-white/60">
              © {new Date().getFullYear()} D0xedDev
            </span>
          </div>
          <div className="flex flex-wrap gap-6 justify-center">
            <a
              href="https://x.com/D0xedDevi0"
              target="_blank"
              rel="noopener noreferrer"
              className="text-white/60 text-sm no-underline hover:text-white transition"
            >
              X / TWITTER
            </a>
            <a
              href="https://clanker.world/clanker/0x1a28785CbD22124007C49473912506cA420100ce"
              target="_blank"
              rel="noopener noreferrer"
              className="text-white/60 text-sm no-underline hover:text-white transition"
            >
              CLANKER
            </a>
            <a
              href="https://moltbook.com/u/d0xeddev"
              target="_blank"
              rel="noopener noreferrer"
              className="text-white/60 text-sm no-underline hover:text-white transition"
            >
              MOLTBOOK
            </a>
          </div>
        </div>
      </footer>
    </main>
  );
}
