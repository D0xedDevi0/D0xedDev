"use client";

import { useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { MotionConfig, motion, type Variants } from "framer-motion";
import AgentAura, { type AgentAuraTone } from "@/app/components/AgentAura";
import BaseSignalField from "@/app/components/BaseSignalField";
import DevioLogoMark from "@/app/components/DevioLogoMark";
import NavBar from "@/app/components/NavBar";
import {
  DevioAction,
  DevioEyebrow,
  DevioPanel,
  DevioSectionHeader,
} from "@/app/components/DevioPrimitives";
import { DEVIO_LINKS } from "@/app/lib/devio-registry";
import { HOME_DESTINATIONS, HOME_TAGLINE } from "@/app/lib/constants";

// ── ASSETS ───────────────────────────────────────────────────────────────────
const BASE_LOGO_URL =
  "https://ik.imagekit.io/cgu27mrqq/Base_logo.png?updatedAt=1770836832348";

const ASSETS = {
  character:
    "https://ik.imagekit.io/cgu27mrqq/Deviomain.jpg?updatedAt=1770821710217",
} as const;

const FOOTER_MEDIA_LINKS = [
  {
    href: "https://www.tiktok.com/@d0xeddev?_r=1&_t=ZT-96juhZcpiPe",
    label: "TikTok",
  },
  { href: "https://suno.com/@d0xeddev", label: "Suno" },
  {
    href: "https://youtube.com/@d0xeddev?si=1X22UVTDIwgPaq7w",
    label: "YouTube",
  },
] as const;

// ── MOTION (restrained, CSS/SVG only) ────────────────────────────────────────
const fadeUp: Variants = {
  hidden: { opacity: 0, y: 18 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
  },
};

const stagger = (i: number) => ({ transition: { delay: i * 0.06 } });

function DestinationGrid() {
  const groups = useMemo(() => {
    const map = new Map<string, typeof HOME_DESTINATIONS>();
    for (const destination of HOME_DESTINATIONS) {
      map.set(destination.group, [
        ...(map.get(destination.group) ?? []),
        destination,
      ]);
    }
    return Array.from(map.entries());
  }, []);

  return (
    <div data-home-destinations className="grid gap-6 md:grid-cols-3">
      {groups.map(([group, destinations]) => (
        <section
          key={group}
          aria-labelledby={`home-group-${group}`}
          className="rounded-3xl border border-white/8 bg-white/[0.028] p-5"
        >
          <h3
            id={`home-group-${group}`}
            className="px-2 pb-3 text-[11px] font-black uppercase tracking-[0.24em] text-base-blue-light font-doto"
          >
            {group}
          </h3>
          <ul className="space-y-2">
            {destinations.map((destination) => (
              <li key={destination.href}>
                <Link
                  href={destination.href}
                  className="group flex items-start justify-between gap-3 rounded-2xl px-2.5 py-2.5 transition hover:bg-base-blue/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-base-blue/70"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-bold leading-tight text-white">
                      {destination.label}
                    </span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-white/50">
                      {destination.blurb}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="mt-0.5 text-base-blue-light transition-transform group-hover:translate-x-0.5"
                  >
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default function Home() {
  // Static Base identity tone — a brand signal, not a live-status assertion.
  // The truth spec forbids presenting unverifiable live/revenue/trading state.
  const auraTone: AgentAuraTone = useMemo<AgentAuraTone>(() => "blue", []);

  return (
    <MotionConfig reducedMotion="user">
    <div className="relative min-h-screen overflow-x-hidden bg-[#050505] text-white digital-noise">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-base-blue focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white"
      >
        Skip to content
      </a>
      <NavBar />
      <main id="main" tabIndex={-1}>

      {/* ── HERO — decide/learn surface ── */}
      <section
        aria-labelledby="hero-statement"
        className="relative flex min-h-screen items-center overflow-hidden pt-20"
      >
        {/* Signature hero hook: Base Signal Field turns the first viewport into a Base-native signal world. */}
        <div className="absolute inset-0" aria-hidden="true">
          <BaseSignalField />
        </div>
        <div
          className="absolute inset-0 z-[1]"
          style={{
            background:
              "radial-gradient(circle at 72% 35%, rgba(0,82,255,0.22), transparent 24%), radial-gradient(circle at center, transparent 0%, #050505 88%)",
          }}
        />
        <div
          className="absolute bottom-0 left-0 right-0 z-[1] h-[320px]"
          style={{ background: "linear-gradient(to bottom, transparent, #050505)" }}
        />
        <div className="scanlines absolute inset-0 z-[2] opacity-10" />

        <div className="relative z-10 mx-auto w-full max-w-[1280px] px-6 py-16">
          <div className="grid items-center gap-12 lg:grid-cols-[1fr_0.9fr] lg:gap-16">
            <div>
              <motion.div
                variants={fadeUp}
                initial="hidden"
                animate="show"
                {...stagger(0)}
              >
                <DevioEyebrow dotTone="blue" className="mb-7">
                  Base L2 · Builder + agent platform
                </DevioEyebrow>
              </motion.div>

              <motion.h1
                id="hero-statement"
                variants={fadeUp}
                initial="hidden"
                animate="show"
                {...stagger(1)}
                className="hero-title-with-base hero-title-with-base--statement max-w-6xl text-[clamp(54px,8.4vw,120px)] font-black leading-[0.8] tracking-[-0.075em] [font-family:var(--font-display)]"
              >
                <span className="hero-title-line hero-title-line--statement">
                  Code.
                </span>
                <span className="hero-title-line hero-title-line--statement">
                  Culture.
                </span>
                <span className="hero-title-base-row hero-title-base-row--statement">
                  <span className="hero-title-base-logo" aria-label="Base">
                    <Image
                      src={BASE_LOGO_URL}
                      alt="Base"
                      width={4096}
                      height={1547}
                      className="hero-title-base-logo__image"
                      unoptimized
                      priority
                    />
                  </span>
                  <span className="hero-title-base-period" aria-hidden="true">
                    .
                  </span>
                </span>
              </motion.h1>

              <motion.p
                variants={fadeUp}
                initial="hidden"
                animate="show"
                {...stagger(2)}
                className="mt-8 max-w-2xl text-lg font-light leading-relaxed text-white/68"
              >
                {HOME_TAGLINE}
              </motion.p>

              <motion.div
                variants={fadeUp}
                initial="hidden"
                animate="show"
                {...stagger(3)}
                className="mt-10 flex flex-wrap gap-4"
              >
                <DevioAction
                  href="/studio"
                  className="devio-action--hero"
                  magnetic
                >
                  Open Studio
                </DevioAction>
                <DevioAction
                  href="/api"
                  variant="ghost"
                  className="devio-action--hero"
                  magnetic
                >
                  Explore the API
                </DevioAction>
                <DevioAction
                  href="/social"
                  variant="secondary"
                  className="devio-action--hero"
                  magnetic
                >
                  Social Feed
                </DevioAction>
              </motion.div>
            </div>

            <motion.div
              variants={fadeUp}
              initial="hidden"
              animate="show"
              {...stagger(2)}
            >
              <DevioPanel tone="subtle" className="p-5">
                <div className="grid grid-cols-[116px_1fr] gap-4 sm:grid-cols-[150px_1fr]">
                  <div className="relative overflow-hidden rounded-2xl border border-white/10">
                    {/* Signature hero hook: Agent Aura renders the Base/agent identity — static tone, no live claims. */}
                    <AgentAura tone={auraTone} />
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
                  <div className="flex min-w-0 flex-col justify-center">
                    <DevioLogoMark
                      variant="compact"
                      subtitle="class: architect"
                    />
                    <p className="mt-3 text-sm leading-6 text-white/58">
                      Based AI builder engine for social signal, x402 intel,
                      agent coordination, and Base-native culture.
                    </p>
                  </div>
                </div>
              </DevioPanel>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ── START HERE — the three things a first-time visitor can actually do.
          Everything else on the page is context for these. ── */}
      <section aria-labelledby="start-here-title" className="relative px-6 py-16">
        <div className="mx-auto max-w-[1280px]">
          <h2
            id="start-here-title"
            className="mb-2 text-[clamp(24px,3vw,34px)] font-black tracking-[-0.02em] text-white [font-family:var(--font-display)]"
          >
            Three things you can do right now
          </h2>
          <p className="mb-8 max-w-2xl text-sm text-white/55">
            No account, no wallet, no payment. Each one finishes in under a minute.
          </p>
          <div className="grid gap-4 md:grid-cols-3">
            <a
              href="/studio"
              className="group rounded-2xl border border-white/10 bg-white/[0.03] p-6 no-underline transition hover:border-[#00d4ff]/40 hover:bg-white/[0.06]"
            >
              <p className="mb-2 text-[11px] font-black uppercase tracking-[0.2em] text-[#00d4ff]/80">
                01 / Build
              </p>
              <p className="mb-2 text-lg font-bold text-white">Draft a Base build in private</p>
              <p className="text-sm text-white/55">
                Write it, save it in this browser, export it. Nothing uploads and nothing
                publishes — drafting is the only capability, on purpose.
              </p>
              <p className="mt-4 text-sm font-semibold text-[#00d4ff] group-hover:underline">
                Open Studio →
              </p>
            </a>
            <a
              href="/studio#verify-receipt"
              className="group rounded-2xl border border-white/10 bg-white/[0.03] p-6 no-underline transition hover:border-[#00d4ff]/40 hover:bg-white/[0.06]"
            >
              <p className="mb-2 text-[11px] font-black uppercase tracking-[0.2em] text-[#00d4ff]/80">
                02 / Verify
              </p>
              <p className="mb-2 text-lg font-bold text-white">Check a file against its receipt</p>
              <p className="text-sm text-white/55">
                SHA-256 byte comparison. It proves the bytes match — not authorship, not
                time. Try the sample files if you have none handy.
              </p>
              <p className="mt-4 text-sm font-semibold text-[#00d4ff] group-hover:underline">
                Verify a receipt →
              </p>
            </a>
            <a
              href="/developers"
              className="group rounded-2xl border border-white/10 bg-white/[0.03] p-6 no-underline transition hover:border-[#00d4ff]/40 hover:bg-white/[0.06]"
            >
              <p className="mb-2 text-[11px] font-black uppercase tracking-[0.2em] text-[#00d4ff]/80">
                03 / Integrate
              </p>
              <p className="mb-2 text-lg font-bold text-white">Hit an endpoint from your agent</p>
              <p className="text-sm text-white/55">
                One free read, plus a no-payment x402 challenge you can inspect before
                spending anything.
              </p>
              <p className="mt-4 text-sm font-semibold text-[#00d4ff] group-hover:underline">
                Read the quick start →
              </p>
            </a>
          </div>
        </div>
      </section>

      {/* ── DESTINATIONS — small number of clear routes ── */}
      <section
        aria-labelledby="destinations-title"
        className="relative px-6 py-16"
      >
        <div className="mx-auto max-w-[1280px]">
          <DevioSectionHeader
            id="destinations-title"
            eyebrow="where to go"
            title={
              <>
                Short cuts to the <span className="text-base-blue">work.</span>
              </>
            }
            copy="A few clear routes into the platform. The full catalog — including de-emphasized operator tools — lives in the command menu."
          />
          <div className="mt-10">
            <DestinationGrid />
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
        <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-6 sm:flex-row">
          <DevioLogoMark
            variant="compact"
            label={`© ${new Date().getFullYear()} D0xedDev · Code. Culture. Base.`}
          />
          <div
            className="flex flex-wrap justify-center gap-x-6 gap-y-2"
            aria-label="D0xedDev media channels"
          >
            <a
              href="https://x.com/D0xedDevi0"
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-white/60 no-underline transition hover:text-white"
            >
              X / TWITTER
            </a>
            <a
              href={DEVIO_LINKS.dexScreener}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-white/60 no-underline transition hover:text-white"
            >
              BANKR · DEVIO
            </a>
            <a
              href="https://moltbook.com/u/d0xeddev"
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-white/60 no-underline transition hover:text-white"
            >
              MOLTBOOK
            </a>
            <Link
              href="/token"
              className="text-sm text-white/60 no-underline transition hover:text-white"
            >
              TOKEN
            </Link>
            <Link
              href="/revenue"
              className="text-sm text-white/60 no-underline transition hover:text-white"
            >
              REVENUE
            </Link>
            <Link
              href="/paraswarm"
              className="text-sm text-white/60 no-underline transition hover:text-white"
            >
              PARASWARM
            </Link>
            <Link
              href="/learn"
              className="text-sm text-white/60 no-underline transition hover:text-white"
            >
              LEARN
            </Link>
            <Link
              href="/not-so-based"
              className="text-sm text-rose-200/70 no-underline transition hover:text-rose-200"
            >
              NOT SO BASED
            </Link>
            <a
              href="https://github.com/D0xedDevi0/D0XEDDEV"
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-white/60 no-underline transition hover:text-white"
            >
              GITHUB
            </a>
            {FOOTER_MEDIA_LINKS.map(({ href, label }) => (
              <a
                key={href}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-white/60 no-underline transition hover:text-white"
              >
                {label.toUpperCase()}
              </a>
            ))}
          </div>
        </div>
      </footer>
    </main>
    </div>
    </MotionConfig>
  );
}
