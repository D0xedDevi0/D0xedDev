"use client";

import Link from "next/link";
import Image from "next/image";

// ── BRAND CONFIG ──
// Base Blue: #0052FF (The core)
// Electric Void: #000000 (The canvas)
// Cyber Glow: #00D4FF (The accent)
const S = {
  baseBlue: "#0052FF",
  baseDark: "#0041CC",
  cyan: "#00D4FF",
  void: "#030305",
  glass: "rgba(5, 10, 30, 0.65)",
  glassBorder: "rgba(0, 82, 255, 0.3)",
  glassHighlight: "rgba(0, 82, 255, 0.15)",
  textMain: "#FFFFFF",
  textDim: "rgba(255, 255, 255, 0.6)",
  heroGrad: "linear-gradient(180deg, rgba(0,0,0,0) 0%, #000000 100%)",
};

// ── ASSETS ──
const ASSETS = {
  logo: "https://ik.imagekit.io/cgu27mrqq/DEVIO_LOGO.png?updatedAt=1772314468568",
  header: "https://ik.imagekit.io/cgu27mrqq/DEVIO_HEADER.png",
  character:
    "https://ik.imagekit.io/cgu27mrqq/Devioturnaround2.jpg?updatedAt=1770820297140",
};

function NavBar() {
  return (
    <nav
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 100,
        background: "rgba(3, 3, 5, 0.85)",
        backdropFilter: "blur(24px)",
        borderBottom: `1px solid ${S.glassBorder}`,
      }}
    >
      <div
        style={{
          maxWidth: 1400,
          margin: "0 auto",
          padding: "0 24px",
          height: 72,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        {/* Brand */}
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 10,
              overflow: "hidden",
              border: `1px solid ${S.baseBlue}`,
              boxShadow: `0 0 15px ${S.baseBlue}40`,
            }}
          >
            <Image
              src={ASSETS.logo}
              alt="Logo"
              width={42}
              height={42}
              unoptimized
            />
          </div>
          <div>
            <div
              style={{
                fontSize: 18,
                fontWeight: 900,
                fontFamily: "var(--font-display)",
                letterSpacing: "-0.02em",
              }}
            >
              D0xedDev
            </div>
            <div
              style={{
                fontSize: 10,
                color: S.baseBlue,
                fontWeight: 700,
                letterSpacing: "0.2em",
                textTransform: "uppercase",
              }}
            >
              Base Intelligence
            </div>
          </div>
        </div>

        {/* Links */}
        <div
          style={{ display: "flex", alignItems: "center", gap: 32 }}
          className="hidden md:flex"
        >
          {[
            { href: "/agents", label: "AGENTS" },
            { href: "/trading", label: "TRADING" },
            { href: "/intel", label: "INTEL" },
            { href: "/token", label: "$DEVIO" },
            { href: "/revenue", label: "REVENUE" },
          ].map((link) => (
            <Link
              key={link.href}
              href={link.href}
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: S.textDim,
                textDecoration: "none",
                letterSpacing: "0.05em",
                transition: "color 0.2s",
              }}
              className="hover:text-white"
            >
              {link.label}
            </Link>
          ))}
          <button
            style={{
              background: S.baseBlue,
              color: "#fff",
              border: "none",
              padding: "10px 20px",
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 800,
              boxShadow: `0 0 20px ${S.baseBlue}60`,
              cursor: "pointer",
              letterSpacing: "0.05em",
            }}
          >
            CONNECT
          </button>
        </div>
      </div>
    </nav>
  );
}

export default function Home() {
  return (
    <main
      style={{
        background: S.void,
        minHeight: "100vh",
        color: S.textMain,
        overflowX: "hidden",
      }}
    >
      <NavBar />

      {/* ── HERO SECTION ── */}
      <section
        style={{
          position: "relative",
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          paddingTop: 80,
        }}
      >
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

        <div
          style={{
            position: "relative",
            zIndex: 10,
            maxWidth: 1400,
            margin: "0 auto",
            padding: "0 24px",
            width: "100%",
          }}
        >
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
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "6px 12px",
                  background: "rgba(0, 82, 255, 0.2)",
                  border: `1px solid ${S.baseBlue}`,
                  borderRadius: 99,
                  marginBottom: 32,
                  boxShadow: `0 0 15px ${S.baseBlue}40`,
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    background: "#22c55e",
                    borderRadius: "50%",
                    boxShadow: "0 0 8px #22c55e",
                  }}
                  className="animate-pulse"
                />
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: "#fff",
                    letterSpacing: "0.1em",
                  }}
                >
                  OPERATIONAL ON BASE L2
                </span>
              </div>

              <h1
                style={{
                  fontSize: 88,
                  fontWeight: 900,
                  lineHeight: 0.9,
                  marginBottom: 24,
                  fontFamily: "var(--font-display)",
                  letterSpacing: "-0.03em",
                  background: `linear-gradient(135deg, #fff 30%, ${S.cyan} 100%)`,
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

              <p
                style={{
                  fontSize: 20,
                  color: S.textDim,
                  maxWidth: 540,
                  lineHeight: 1.6,
                  marginBottom: 48,
                  fontWeight: 300,
                }}
              >
                Deploy autonomous agents. Trade with AI precision. Access
                x402-gated intel. Built by{" "}
                <strong style={{ color: S.baseBlue }}>D0xedDev</strong> for the
                Base superchain.
              </p>

              <div style={{ display: "flex", gap: 16 }}>
                <Link
                  href="/token"
                  style={{
                    padding: "16px 36px",
                    background: S.baseBlue,
                    color: "#fff",
                    borderRadius: 12,
                    fontWeight: 800,
                    fontSize: 15,
                    textDecoration: "none",
                    boxShadow: `0 0 40px ${S.baseBlue}60`,
                    border: `1px solid ${S.baseBlue}`,
                  }}
                >
                  BUY $DEVIO
                </Link>
                <Link
                  href="/agents"
                  style={{
                    padding: "16px 36px",
                    background: "rgba(255,255,255,0.05)",
                    color: "#fff",
                    borderRadius: 12,
                    fontWeight: 700,
                    fontSize: 15,
                    textDecoration: "none",
                    border: "1px solid rgba(255,255,255,0.2)",
                    backdropFilter: "blur(10px)",
                  }}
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
                  border: `1px dashed ${S.baseBlue}`,
                  borderRadius: "50%",
                  opacity: 0.3,
                  animation: "spin 20s linear infinite",
                }}
              />

              <div
                style={{
                  background: "rgba(10, 15, 40, 0.7)",
                  backdropFilter: "blur(20px)",
                  border: `1px solid ${S.baseBlue}`,
                  borderRadius: 24,
                  padding: 24,
                  boxShadow: `0 0 60px ${S.baseBlue}20`,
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
                      style={{
                        fontSize: 24,
                        fontWeight: 900,
                        fontFamily: "var(--font-display)",
                      }}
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
                        style={{
                          fontSize: 11,
                          color: S.cyan,
                          letterSpacing: "0.1em",
                        }}
                      >
                        CLASS: ARCHITECT
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: "#22c55e",
                          letterSpacing: "0.1em",
                        }}
                      >
                        STATUS: ONLINE
                      </div>
                    </div>
                  </div>
                </div>

                {/* Data Rows */}
                <div
                  style={{
                    marginTop: 20,
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 12,
                  }}
                >
                  <div
                    style={{
                      background: "rgba(0,0,0,0.4)",
                      padding: 12,
                      borderRadius: 8,
                    }}
                  >
                    <div
                      style={{
                        fontSize: 10,
                        color: S.textDim,
                        marginBottom: 4,
                      }}
                    >
                      NET WORTH
                    </div>
                    <div
                      style={{
                        fontSize: 16,
                        fontWeight: 700,
                        fontFamily: "monospace",
                      }}
                    >
                      1.2M $DEVIO
                    </div>
                  </div>
                  <div
                    style={{
                      background: "rgba(0,0,0,0.4)",
                      padding: 12,
                      borderRadius: 8,
                    }}
                  >
                    <div
                      style={{
                        fontSize: 10,
                        color: S.textDim,
                        marginBottom: 4,
                      }}
                    >
                      UPTIME
                    </div>
                    <div
                      style={{
                        fontSize: 16,
                        fontWeight: 700,
                        fontFamily: "monospace",
                      }}
                    >
                      99.9%
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── STATS TICKER ── */}
      <div
        style={{
          borderTop: `1px solid ${S.glassBorder}`,
          borderBottom: `1px solid ${S.glassBorder}`,
          background: "rgba(0, 82, 255, 0.05)",
        }}
      >
        <div
          style={{
            maxWidth: 1400,
            margin: "0 auto",
            display: "flex",
            justifyContent: "space-between",
            padding: "24px 24px",
          }}
        >
          {[
            { k: "TOKEN PRICE", v: "$0.0042", c: S.cyan },
            { k: "MARKET CAP", v: "$4.2M", c: "#fff" },
            { k: "HOLDERS", v: "1,337", c: "#fff" },
            { k: "CHAIN ID", v: "8453 (BASE)", c: S.baseBlue },
          ].map((stat) => (
            <div key={stat.k}>
              <div
                style={{
                  fontSize: 10,
                  color: S.textDim,
                  letterSpacing: "0.1em",
                  marginBottom: 4,
                }}
              >
                {stat.k}
              </div>
              <div
                style={{
                  fontSize: 24,
                  fontWeight: 900,
                  fontFamily: "monospace",
                  color: stat.c,
                }}
              >
                {stat.v}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── FEATURES GRID ── */}
      <section style={{ padding: "120px 24px", position: "relative" }}>
        <div style={{ maxWidth: 1280, margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: 80 }}>
            <h2
              style={{
                fontSize: 48,
                fontWeight: 900,
                marginBottom: 16,
                fontFamily: "var(--font-display)",
              }}
            >
              BUILT FOR <span style={{ color: S.baseBlue }}>BASE</span>
            </h2>
            <p style={{ fontSize: 18, color: S.textDim }}>
              The complete stack for the agentic future.
            </p>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: 24,
            }}
          >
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
                style={{
                  background: "rgba(255,255,255,0.02)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  padding: 40,
                  borderRadius: 24,
                  transition: "all 0.3s",
                }}
                className="hover:bg-white/5 hover:border-blue-500/50"
              >
                <div style={{ fontSize: 40, marginBottom: 24 }}>{f.i}</div>
                <h3 style={{ fontSize: 24, fontWeight: 800, marginBottom: 12 }}>
                  {f.t}
                </h3>
                <p style={{ fontSize: 15, color: S.textDim, lineHeight: 1.6 }}>
                  {f.d}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer
        style={{
          borderTop: "1px solid rgba(255,255,255,0.1)",
          padding: "60px 24px",
          background: "#000",
        }}
      >
        <div
          style={{
            maxWidth: 1400,
            margin: "0 auto",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Image
              src={ASSETS.logo}
              alt="Logo"
              width={32}
              height={32}
              unoptimized
              style={{ borderRadius: 8 }}
            />
            <span style={{ fontWeight: 700, fontSize: 14, color: S.textDim }}>
              © 2026 D0xedDev
            </span>
          </div>
          <div style={{ display: "flex", gap: 24 }}>
            <a
              href="https://x.com/D0xedDevi0"
              target="_blank"
              style={{ color: S.textDim, fontSize: 14, textDecoration: "none" }}
            >
              X / TWITTER
            </a>
            <a
              href="https://clanker.world/clanker/0x1a28785CbD22124007C49473912506cA420100ce"
              target="_blank"
              style={{ color: S.textDim, fontSize: 14, textDecoration: "none" }}
            >
              CLANKER
            </a>
            <a
              href="https://moltbook.com/u/d0xeddev"
              target="_blank"
              style={{ color: S.textDim, fontSize: 14, textDecoration: "none" }}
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
