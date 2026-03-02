"use client";

import Link from "next/link";
import Image from "next/image";
import NavBar from "@/app/components/NavBar";
import { LOGO_URL } from "@/app/lib/constants";

// ── ASSETS ──
const ASSETS = {
  header: "https://ik.imagekit.io/cgu27mrqq/DEVIO_HEADER.png",
  character:
    "https://ik.imagekit.io/cgu27mrqq/Devioturnaround2.jpg?updatedAt=1770820297140",
};

export default function Home() {
  return (
    <main className="min-h-screen text-white overflow-x-hidden bg-[#030305]">
      <NavBar activePage="home" />

      {/* ── HERO SECTION ── */}
      <section className="relative min-h-screen flex items-center pt-20">
        {/* Immersive Background */}
        <div style={{ position: "absolute", inset: 0, zIndex: 0 }}>
          <Image
            src={ASSETS.header}
            alt="Base Command Center"
            fill
            style={{ objectFit: "cover", opacity: 0.6 }}
            unoptimized
            priority
          />
          {/* Vignette & Fade */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "radial-gradient(circle at center, transparent 0%, #030305 90%)",
            }}
          />
          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: "400px",
              background: "linear-gradient(to bottom, transparent, #030305)",
            }}
          />
          {/* Scanlines */}
          <div
            className="scanlines"
            style={{ position: "absolute", inset: 0, opacity: 0.15 }}
          />
        </div>

        <div className="relative z-10 max-w-[1400px] mx-auto px-6 w-full">
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 0.8fr",
              gap: 80,
              alignItems: "center",
            }}
            className="hero-grid"
          >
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
                className="text-[88px] font-black leading-[0.9] mb-6 tracking-[-0.03em] bg-clip-text text-transparent [font-family:var(--font-display)]"
                style={{
                  background:
                    "linear-gradient(135deg, #fff 30%, var(--cyan-blue) 100%)",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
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

              <div className="flex gap-4">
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
            <div style={{ position: "relative" }}>
              {/* Spinning Ring */}
              <div
                style={{
                  position: "absolute",
                  inset: -40,
                  border: "1px dashed var(--base-blue)",
                  borderRadius: "50%",
                  opacity: 0.3,
                  animation: "spin 20s linear infinite",
                }}
              />

              <div
                style={{
                  background: "rgba(10, 15, 40, 0.7)",
                  backdropFilter: "blur(20px)",
                  border: "1px solid var(--base-blue)",
                  borderRadius: 24,
                  padding: 24,
                  boxShadow: "0 0 60px rgba(0,82,255,0.2)",
                  position: "relative",
                  overflow: "hidden",
                }}
              >
                {/* Character Image */}
                <div
                  style={{
                    position: "relative",
                    borderRadius: 16,
                    overflow: "hidden",
                    border: "1px solid rgba(255,255,255,0.1)",
                  }}
                >
                  <Image
                    src={ASSETS.character}
                    alt="Agent"
                    width={500}
                    height={600}
                    style={{ width: "100%", height: "auto", display: "block" }}
                    unoptimized
                  />
                  {/* HUD Overlay */}
                  <div
                    style={{
                      position: "absolute",
                      bottom: 0,
                      left: 0,
                      right: 0,
                      padding: 20,
                      background:
                        "linear-gradient(to top, rgba(0,0,0,0.9), transparent)",
                    }}
                  >
                    <div
                      className="[font-family:var(--font-display)]"
                      style={{ fontSize: 24, fontWeight: 900 }}
                    >
                      D0xed Dev
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginTop: 8,
                      }}
                    >
                      <div
                        className="text-[11px] tracking-widest"
                        style={{ color: "var(--cyan-blue)" }}
                      >
                        CLASS: ARCHITECT
                      </div>
                      <div className="text-[11px] text-green-400 tracking-widest">
                        STATUS: ONLINE
                      </div>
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
        <div className="max-w-[1400px] mx-auto flex justify-between px-6 py-6">
          {[
            { k: "TOKEN PRICE", v: "$0.0042", c: "var(--cyan-blue)" },
            { k: "MARKET CAP", v: "$4.2M", c: "#fff" },
            { k: "HOLDERS", v: "1,337", c: "#fff" },
            { k: "CHAIN ID", v: "8453 (BASE)", c: "var(--base-blue)" },
          ].map((stat) => (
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

          <div className="grid grid-cols-3 gap-6">
            {[
              {
                t: "Clawnch Launchpad",
                d: "Verified agent token deployment with automated liquidity management.",
                i: "🚀",
              },
              {
                t: "MoltBunker Survival",
                d: "Decentralized, encrypted container hosting for agent redundancy.",
                i: "🛡️",
              },
              {
                t: "x402 Payments",
                d: "Monetize API endpoints and agent intel with USDC on Base.",
                i: "💳",
              },
            ].map((f) => (
              <div
                key={f.t}
                className="bg-white/[0.02] border border-white/[0.08] p-10 rounded-3xl transition-all duration-300 hover:bg-white/5 hover:border-blue-500/50"
              >
                <div className="text-4xl mb-6">{f.i}</div>
                <h3 className="text-2xl font-extrabold mb-3">{f.t}</h3>
                <p className="text-[15px] text-white/60 leading-relaxed">
                  {f.d}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer className="border-t border-white/10 py-[60px] px-6 bg-black">
        <div className="max-w-[1400px] mx-auto flex justify-between items-center">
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
              © 2026 D0xedDev
            </span>
          </div>
          <div className="flex gap-6">
            <a
              href="https://x.com/D0xedDevi0"
              target="_blank"
              className="text-white/60 text-sm no-underline hover:text-white transition"
            >
              X / TWITTER
            </a>
            <a
              href="https://clanker.world/clanker/0x1a28785CbD22124007C49473912506cA420100ce"
              target="_blank"
              className="text-white/60 text-sm no-underline hover:text-white transition"
            >
              CLANKER
            </a>
            <a
              href="https://moltbook.com/u/d0xeddev"
              target="_blank"
              className="text-white/60 text-sm no-underline hover:text-white transition"
            >
              MOLTBOOK
            </a>
          </div>
        </div>
      </footer>

      <style jsx global>{`
        @keyframes spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }
        .hero-grid {
          grid-template-columns: 1fr;
          text-align: center;
        }
        @media (min-width: 1024px) {
          .hero-grid {
            grid-template-columns: 1fr 0.8fr;
            text-align: left;
          }
        }
      `}</style>
    </main>
  );
}
