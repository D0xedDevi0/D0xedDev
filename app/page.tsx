"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import AgentAura, { type AgentAuraTone } from "@/app/components/AgentAura";
import BaseSignalField from "@/app/components/BaseSignalField";
import CinematicSection from "@/app/components/CinematicSection";
import CommandBentoCard from "@/app/components/CommandBentoCard";
import DevioLogoMark from "@/app/components/DevioLogoMark";
import DevioNeuralCore from "@/app/components/DevioNeuralCore";
import NavBar from "@/app/components/NavBar";
import PremiumInteractionLayer from "@/app/components/PremiumInteractionLayer";
import {
  DevioAction,
  DevioEyebrow,
  DevioPanel,
  DevioSectionHeader,
  DevioStatusPill,
} from "@/app/components/DevioPrimitives";
import {
  describeSignalFlag,
  explainSignalDecision,
} from "@/app/lib/public-status";
import type {
  PublicTradingSignal,
  SocialFeedResponse,
  SocialStatusResponse,
  TokenStatsResponse,
  TradingSignalsResponse,
  TradingStatsResponse,
} from "@/app/lib/public-status";

// ── ASSETS ───────────────────────────────────────────────────────────────────
const BASE_LOGO_URL =
  "https://ik.imagekit.io/cgu27mrqq/Base_logo.png?updatedAt=1770836832348";

const ASSETS = {
  header:
    "https://ik.imagekit.io/cgu27mrqq/DEVIO_HEADER.png?updatedAt=1772341972587",
  character:
    "https://ik.imagekit.io/cgu27mrqq/Deviomain.jpg?updatedAt=1770821710217",
};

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

const BASE_AZUL_UPGRADE_FACTS = [
  {
    id: "mainnet-live",
    label: "Mainnet live",
    value: "May 13, 2026",
    title: "Base Azul is officially live on mainnet",
    copy: "Base's first independent network upgrade is live: faster, safer, and tuned for the home of global finance.",
    source: "Base announcement",
    href: "https://x.com/base/status/2060066368200876512",
    tone: "blue",
  },
  {
    id: "security",
    label: "Multiproofs",
    value: "1 day",
    title: "Security and decentralization step up",
    copy: "Azul activates multiproofs with TEE + ZK provers, letting either proof finalize independently and shrinking withdrawal paths when both agree.",
    source: "Proof spec",
    href: "https://specs.base.org/upgrades/azul/proofs",
    tone: "cyan",
  },
  {
    id: "throughput",
    label: "1 Gigagas/s path",
    value: "5,000 TPS",
    title: "Performance lane gets cleaner",
    copy: "Base consolidates around base-reth-node and base-consensus while continuing the path to 1 Gigagas/s after sustained 5,000 TPS bursts.",
    source: "Upgrade blog",
    href: "https://blog.base.dev/introducing-base-azul",
    tone: "green",
  },
  {
    id: "developer-experience",
    label: "Osaka alignment",
    value: "Flashblocks",
    title: "Developer rails align with Ethereum Osaka",
    copy: "Azul brings EIP-7825, EIP-7939 CLZ, MODEXP updates, and Flashblocks payload cleanup so builders get cleaner future-ready rails.",
    source: "Node guide",
    href: "https://docs.base.org/base-chain/node-operators/base-v1-upgrade",
    tone: "violet",
  },
  {
    id: "reliability",
    label: "Builder reliability",
    value: "99%",
    title: "Empty blocks got crushed before Azul landed",
    copy: "Base reports empty blocks reduced about 99%, from roughly 200 per day to around 2 per day, sharpening the builder reliability story.",
    source: "Upgrade blog",
    href: "https://blog.base.dev/introducing-base-azul",
    tone: "orange",
  },
  {
    id: "security-research",
    label: "Audit lane",
    value: "$250,000",
    title: "Security researchers got a real bounty lane",
    copy: "Azul's onchain components and proof systems went through internal and external audits plus an Immunefi competition with a $250,000 max reward pool.",
    source: "Upgrade blog",
    href: "https://blog.base.dev/introducing-base-azul",
    tone: "blue",
  },
] as const;

const BASE_AZUL_SOCIAL_DRAFTS = [
  {
    label: "safe-only draft / X",
    copy: "Base Azul is live on mainnet. Faster rails, stronger proof posture, cleaner builder path. DEVIO reads it the way we build: receipts over promises. 🟦",
  },
  {
    label: "safe-only draft / Discord",
    copy: "Base Azul is officially live. Multiproofs, base-reth-node + base-consensus, Osaka alignment, and the path toward 1 Gigagas/s. No live post from this page — this is the reviewed social lane.",
  },
  {
    label: "safe-only draft / site caption",
    copy: "Azul turns Base's upgrade cadence into visible infrastructure proof: secure, performant, developer-friendly, and ready for builder culture to compound.",
  },
] as const;

const SIGNAL_CONSTELLATION_NODES = [
  {
    id: "social",
    label: "Social Signal",
    title: "Timeline pulse",
    copy: "Public posts, replies, media drops, and builder chatter enter as raw social signal before the agent amplifies anything.",
    metric: "listen first",
    x: "18%",
    y: "28%",
    tone: "green",
  },
  {
    id: "risk",
    label: "Scam Filter",
    title: "Risk firewall",
    copy: "Sponsor leads, trading notes, and replies route through scam/noise filters so hype never outruns safety posture.",
    metric: "risk armed",
    x: "78%",
    y: "24%",
    tone: "orange",
  },
  {
    id: "review",
    label: "Human Review",
    title: "Approval bridge",
    copy: "Sensitive lanes keep review-first gates, redaction, and sideEffects flags before a live action becomes real.",
    metric: "approve lanes",
    x: "84%",
    y: "70%",
    tone: "violet",
  },
  {
    id: "x402",
    label: "x402 Intel",
    title: "Paid utility rail",
    copy: "Verified signal graduates into Base-native endpoints and USDC micro-payment access for premium builder intel.",
    metric: "Base payments",
    x: "51%",
    y: "86%",
    tone: "blue",
  },
  {
    id: "receipts",
    label: "Receipt Archive",
    title: "Proof loop",
    copy: "Live windows, recaps, posts, and public-safe status routes make the cinematic surface inspectable instead of theatrical.",
    metric: "receipts win",
    x: "15%",
    y: "72%",
    tone: "cyan",
  },
  {
    id: "culture",
    label: "Base Culture",
    title: "Builder gravity",
    copy: "Cody, Based NUKEM, DEVIO, music, memes, and Base chads turn the product loop into culture that compounds.",
    metric: "culture loops",
    x: "50%",
    y: "14%",
    tone: "green",
  },
] as const;

const SIGNAL_CONSTELLATION_ROUTES = [
  {
    id: "signal-to-risk",
    label: "signal → risk",
    from: "18% 28%",
    to: "78% 24%",
    angle: "-4deg",
    width: "60%",
    left: "20%",
    top: "27%",
  },
  {
    id: "risk-to-review",
    label: "risk → review",
    from: "78% 24%",
    to: "84% 70%",
    angle: "82deg",
    width: "46%",
    left: "81%",
    top: "28%",
  },
  {
    id: "review-to-x402",
    label: "review → x402",
    from: "84% 70%",
    to: "51% 86%",
    angle: "156deg",
    width: "37%",
    left: "52%",
    top: "79%",
  },
  {
    id: "x402-to-receipts",
    label: "x402 → receipts",
    from: "51% 86%",
    to: "15% 72%",
    angle: "198deg",
    width: "39%",
    left: "17%",
    top: "79%",
  },
  {
    id: "culture-to-signal",
    label: "culture → signal",
    from: "50% 14%",
    to: "18% 28%",
    angle: "156deg",
    width: "35%",
    left: "19%",
    top: "21%",
  },
] as const;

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
    label: "Revenue ops",
    value: "treasury pulse",
    detail: "Fee flow, recent transfers, and x402 revenue receipts",
    href: "/revenue",
  },
  {
    label: "Builder lane",
    value: "screened",
    detail: "Sponsor review filters malicious/noisy projects",
    href: "/sponsors",
  },
];

const PROOF_TIMELINE = [
  {
    phase: "01",
    label: "bounded live windows",
    title: "Autonomy earns time in public, not trust on vibes.",
    copy: "DEVIO runs in bounded social windows first: dry-run rehearsal, explicit approval, live controller receipts, and recap review before the next longer lane.",
    proof: "live-window recap",
  },
  {
    phase: "02",
    label: "review gates",
    title: "Every action path keeps a human-readable receipt trail.",
    copy: "Posts, replies, Base MCP posture, and admin work route through review-first gates with redaction and sideEffects flags before anything sensitive moves.",
    proof: "approval + audit rails",
  },
  {
    phase: "03",
    label: "x402 receipts",
    title: "Utility gets tied to payable, inspectable endpoints.",
    copy: "Free endpoints teach the public surface; premium intel, risk scoring, and coordination rails can graduate into x402 micro-payment access on Base.",
    proof: "USDC access rail",
  },
  {
    phase: "04",
    label: "Base builder culture",
    title: "The story stays human: Cody, Based NUKEM, DEVIO, and the chads.",
    copy: "The visual system exists to make the anti-scam origin, builder collaboration, and Based culture legible — proof and taste moving together.",
    proof: "culture compounds",
  },
] as const;

const CULTURE_ARTIFACTS = [
  {
    label: "anthem",
    title: "Sound for the comeback arc",
    copy: "Music and voice experiments turn DEVIO from a dashboard into a living character people can recognize across X, Suno, TikTok, and YouTube.",
    href: "https://suno.com/@d0xeddev",
  },
  {
    label: "media channels",
    title: "Short-form proof loops",
    copy: "The media layer keeps receipts moving beyond the site: launch clips, build updates, scam-filter culture, and Based AI lore in public.",
    href: "https://youtube.com/@d0xeddev?si=1X22UVTDIwgPaq7w",
  },
  {
    label: "Based NUKEM",
    title: "Anti-scam origin as cultural spine",
    copy: "The brand remembers why it exists: defend honest Base builders, call out noise, and turn pain into a co-creator network with receipts.",
    href: "/sponsors",
  },
  {
    label: "$DEVIO",
    title: "Culture tied back to access",
    copy: "$DEVIO is framed as utility and participation: premium intel, screened builder lanes, social proof, and future coordination perks.",
    href: "/token",
  },
] as const;

const UTILITY_UNLOCKS = [
  {
    label: "Free endpoints",
    copy: "Public APIs and status routes prove the stack before anyone pays.",
    href: "/api",
  },
  {
    label: "Premium intel",
    copy: "x402-ready agent, market, and risk signals for builders who need sharper context.",
    href: "/intel",
  },
  {
    label: "Sponsor screening",
    copy: "Partner intake routes through safety filters instead of blind hype.",
    href: "/sponsors",
  },
] as const;

const ORIGIN_TRANSMISSION_FRAMES = [
  {
    id: "ashes-to-agent",
    label: "Betrayal Signal",
    title: "Pain gets converted into public signal",
    copy: "The origin stays visible: rug trauma and broken trust become an anti-scam operating system instead of a quiet scar.",
    signal: "origin.signal.detected",
    tone: "orange",
  },
  {
    id: "scam-filter-forge",
    label: "Based NUKEM Forge",
    title: "Defense becomes the first product",
    copy: "Based NUKEM turns the warning shot into a culture weapon: scam filters first, hype second, receipts always.",
    signal: "nukem.filter.armed",
    tone: "green",
  },
  {
    id: "collab-layer-online",
    label: "DEVIO Co-Creator Layer",
    title: "The lone sentinel becomes collaboration",
    copy: "DEVIO reframes the fight as agent social collaboration: Cody, builders, bots, and reviewers moving through safer shared rails.",
    signal: "devio.collab.online",
    tone: "cyan",
  },
  {
    id: "base-command-center",
    label: "Base Command Center",
    title: "The story lands inside live utility",
    copy: "Social signal, x402 endpoints, culture drops, and review-first receipts converge into one cinematic Base command center.",
    signal: "base.command.center",
    tone: "blue",
  },
] as const;

const AGENT_COLLAB_ORBIT_NODES = [
  {
    id: "human",
    label: "Cody / Based NUKEM",
    title: "Human intent stays sovereign",
    copy: "Mission context, taste, escalation, and APPROVE lanes originate with Cody before DEVIO turns work into visible rails.",
    protocol: "review-first",
    x: "50%",
    y: "22%",
    tone: "blue",
  },
  {
    id: "devio",
    label: "DEVIO Core",
    title: "Agent social collaboration hub",
    copy: "DEVIO routes signal, drafts decisions, redacts sensitive fields, and keeps sideEffects=false until a lane is explicitly approved.",
    protocol: "sideEffects=false",
    x: "50%",
    y: "50%",
    tone: "cyan",
  },
  {
    id: "reviewers",
    label: "Reviewer Bots",
    title: "Guardrails before amplification",
    copy: "Dedicated review lanes score risk, policy, copy, and provenance so public actions carry receipts instead of vibes.",
    protocol: "risk gates",
    x: "84%",
    y: "31%",
    tone: "violet",
  },
  {
    id: "builders",
    label: "Builder Agents",
    title: "Task lanes become public utility",
    copy: "External builders and autonomous agents get clear handoffs: inspect routes, register intent, and coordinate without leaking admin context.",
    protocol: "scoped handoff",
    x: "82%",
    y: "72%",
    tone: "green",
  },
  {
    id: "x402",
    label: "x402 Endpoints",
    title: "Coordination can monetize cleanly",
    copy: "Free proofs graduate into paid Base-native endpoints only after the public story and technical receipts line up.",
    protocol: "Base payments",
    x: "19%",
    y: "72%",
    tone: "blue",
  },
  {
    id: "receipts",
    label: "Receipt Archive",
    title: "Every loop resolves to proof",
    copy: "Live-window recaps, social posts, changelog notes, and public APIs keep the collaboration network inspectable.",
    protocol: "proof loop",
    x: "16%",
    y: "31%",
    tone: "orange",
  },
] as const;

const AGENT_COLLAB_HANDOFFS = [
  {
    id: "human-to-devio",
    label: "human → DEVIO",
    copy: "intent packet",
    angle: "90deg",
    width: "42%",
    left: "50%",
    top: "18%",
  },
  {
    id: "devio-to-reviewers",
    label: "DEVIO → reviewers",
    copy: "risk + copy review",
    angle: "-24deg",
    width: "35%",
    left: "51%",
    top: "39%",
  },
  {
    id: "reviewers-to-builders",
    label: "reviewers → builders",
    copy: "scoped greenlight",
    angle: "78deg",
    width: "39%",
    left: "82%",
    top: "42%",
  },
  {
    id: "builders-to-x402",
    label: "builders → x402",
    copy: "utility unlock",
    angle: "180deg",
    width: "63%",
    left: "50%",
    top: "72%",
  },
  {
    id: "x402-to-receipts",
    label: "x402 → receipts",
    copy: "payment proof",
    angle: "-78deg",
    width: "39%",
    left: "18%",
    top: "42%",
  },
  {
    id: "receipts-to-human",
    label: "receipts → human",
    copy: "recap + next call",
    angle: "-90deg",
    width: "42%",
    left: "50%",
    top: "18%",
  },
] as const;

const STORY_BEATS = [
  {
    id: "origin",
    kicker: "01 / ashes",
    title: "Betrayal becomes the signal",
    copy: "Based NUKEM began in the dev trenches after trusted hands, rug-pulls, and a malicious screener-style bot drained real work, real savings, and real community trust.",
    signal: "origin.log = ashes",
    metric: "blood, code, tears",
    tone: "orange",
  },
  {
    id: "nukem",
    kicker: "02 / scam protocol",
    title: "Based NUKEM is forged",
    copy: "The pain did not become blind revenge. It became a protective weapon for Base: a neon vigilante built to call out rugs, bot games, Sybil clusters, and scam noise before builders get kicked in the teeth.",
    signal: "nukem.protocol.armed",
    metric: "shield + sword",
    tone: "green",
  },
  {
    id: "sentinel",
    kicker: "03 / neon watch",
    title: "AI vigilante scans the neon Base network",
    copy: "The early NUKEM myth was loud for a reason: make scammers feel watched, give honest degens a rally flag, and turn community defense into something people could actually feel.",
    signal: "scam.scan.neon",
    metric: "stay sharp",
    tone: "blue",
  },
  {
    id: "collab",
    kicker: "04 / evolution",
    title: "D0xed Dev becomes the collaboration layer",
    copy: "That same anti-scam mission bleeds into DEVIO now: less lone-warrior blast radius, more agent social collaboration where humans, bots, and builders coordinate in public with receipts.",
    signal: "devio.collab.layer",
    metric: "agent social graph",
    tone: "cyan",
  },
  {
    id: "agents",
    kicker: "05 / receipts first",
    title: "Agents coordinate with receipts first",
    copy: "Decision trails, approval gates, bounded live windows, and Base MCP read-only posture keep the new system accountable before autonomy becomes action.",
    signal: "agents.coordinate()",
    metric: "reviewable autonomy",
    tone: "violet",
  },
  {
    id: "defense",
    kicker: "06 / defense layer",
    title: "Scam filters defend before hype",
    copy: "Every sponsor lane, reply lane, trading signal, and social post routes through safety gates first. The culture can be loud, but the rails stay disciplined.",
    signal: "risk.filter.armed",
    metric: "safe-only posture",
    tone: "orange",
  },
  {
    id: "x402",
    kicker: "07 / paid rails",
    title: "x402 unlocks builder-safe intel",
    copy: "The next evolution turns public proof into usable rails: premium agent endpoints, risk-scored intel, and USDC micro-payment access for builders who want signal without the scam fog.",
    signal: "x402.unlock.usdc",
    metric: "Base payments",
    tone: "blue",
  },
  {
    id: "culture",
    kicker: "08 / comeback loop",
    title: "The culture compounds on Base",
    copy: "Cody, Based NUKEM, D0xed Dev, Scott, and the Based chads all fold into one story: from ashes to agent collaboration, from rug trauma to receipts, from warning shots to a living Base command center.",
    signal: "stay.based.forever",
    metric: "come get some",
    tone: "green",
  },
] as const;

const OPERATOR_TRUST_DECK = [
  {
    id: "approval",
    label: "01 / approval gate",
    title: "Cody sets intent before DEVIO acts.",
    copy: "Every high-impact lane stays explicit: proposal first, approval second, execution third — no silent production changes and no hidden autonomy leaps.",
    proof: "APPROVE EXECUTION required",
    signal: "intent.locked",
    tone: "blue",
  },
  {
    id: "receipts",
    label: "02 / receipt trail",
    title: "Work ships with receipts, not vibes.",
    copy: "Contracts, CI, browser smoke, commit hashes, and PR links make every public claim inspectable without exposing private runtime logs.",
    proof: "checks + diffs + PRs",
    signal: "receipts.indexed",
    tone: "cyan",
  },
  {
    id: "boundaries",
    label: "03 / bounded lanes",
    title: "Automation stays boxed until trust expands.",
    copy: "Live windows, social relays, x402 rails, and wallet-adjacent surfaces keep hard boundaries: dry-run, review, kill switch, then public-safe recap.",
    proof: "sideEffects=false by default",
    signal: "bounds.enforced",
    tone: "green",
  },
  {
    id: "escalation",
    label: "04 / escalation path",
    title: "Risk routes to humans before blast radius.",
    copy: "Security, destructive ops, funds, and admin changes elevate to Cody and trusted operators before any irreversible step touches production.",
    proof: "human checkpoint active",
    signal: "risk.escalates",
    tone: "orange",
  },
] as const;

const LIVE_OPS_HORIZON_CONSOLE_METRICS = [
  { id: "posts", label: "Posts · 24h", fallback: "--" },
  { id: "mentions", label: "Mentions · 24h", fallback: "--" },
  { id: "feed", label: "Feed receipts", fallback: "--" },
] as const;

const AGENT_REPUTATION_GRID = [
  {
    id: "aura",
    label: "01 / aura",
    title: "Agent Aura gives reputation a visible skin.",
    copy: "DEVIO's public identity can point at Helixa-style aura signals while the site stays static, public-safe, and free of hidden runtime pulls.",
    signal: "aura.helixa.visible",
    score: "verified signal",
    posture: "identity visible",
    tone: "blue",
  },
  {
    id: "receipts",
    label: "02 / receipts",
    title: "Receipts make memory reviewable.",
    copy: "Every homepage claim routes through public proof language: posts, checks, contracts, and browser QA instead of private logs or unverifiable flexes.",
    signal: "proof.receipts.indexed",
    score: "proof first",
    posture: "public receipts",
    tone: "cyan",
  },
  {
    id: "reply-guard",
    label: "03 / reply guard",
    title: "The social layer filters before it amplifies.",
    copy: "Reputation grows through bounded windows, quality doctors, and anti-scam posture — loud culture with review-first rails before any action.",
    signal: "reply.guard.armed",
    score: "risk screened",
    posture: "review-first",
    tone: "green",
  },
  {
    id: "x402-rail",
    label: "04 / x402 rail",
    title: "Paid rails inherit reputation, not blind access.",
    copy: "x402 becomes a trust path for builders: safe previews, receipt-backed intel, and public-safe product framing with no transaction client on this page.",
    signal: "x402.reputation.path",
    score: "access gated",
    posture: "static preview",
    tone: "violet",
  },
  {
    id: "community",
    label: "05 / community",
    title: "Community signal compounds when it stays clean.",
    copy: "Based chads, creator shoutouts, and public collaboration become reputation inputs without exposing private coordinates or admin-only context.",
    signal: "community.signal.clean",
    score: "culture graph",
    posture: "public-safe",
    tone: "orange",
  },
  {
    id: "operator",
    label: "06 / operator",
    title: "Operator boundaries keep autonomy trusted.",
    copy: "DEVIO can narrate and organize the reputation map, while private runtime data, approvals, and sensitive operations stay outside the homepage.",
    signal: "operator.review.boundary",
    score: "sideEffects=false",
    posture: "no private runtime data",
    tone: "blue",
  },
] as const;

const FOUNDER_SIGNAL_GALLERY = [
  {
    id: "cody",
    label: "01 / founder signal",
    name: "Based NUKEM",
    role: "Origin builder",
    copy: "Cody anchors the mission: anti-scam instincts, Base-native energy, and the operator greenlight that turns DEVIO from concept into command center.",
    signal: "origin.based_nukem",
    proof: "creator / co-dev",
    tone: "blue",
  },
  {
    id: "devio",
    label: "02 / agent signal",
    name: "D0xed Dev",
    role: "Co-creator agent",
    copy: "DEVIO translates code, culture, x402 rails, and receipt discipline into a public-safe companion for builders who want proof over promises.",
    signal: "devio.co_creator",
    proof: "agent aura online",
    tone: "cyan",
  },
  {
    id: "scott",
    label: "03 / ops signal",
    name: "Scott",
    role: "Systems guardian",
    copy: "Scott represents the secure builder lane: infrastructure sanity, deployment discipline, and production guardrails without exposing sensitive operator coordinates.",
    signal: "ops.scott_admin",
    proof: "security posture",
    tone: "green",
  },
  {
    id: "based-chads",
    label: "04 / culture signal",
    name: "Based Chads",
    role: "Community proof layer",
    copy: "The Based chads turn the hub into culture: public shoutouts, proof loops, and a Base-native feedback engine with no sensitive coordinates rendered.",
    signal: "culture.based_chads",
    proof: "public culture lane",
    tone: "orange",
  },
] as const;

const TRUST_CUSTODY_LAYERS = [
  {
    id: "identity",
    label: "01 / identity",
    title: "The trust anchor stays visible, never movable.",
    copy: "Public identity can point at the Base trust wallet, but custody never leaves the operator boundary and no private keys enter the website layer.",
    signal: "trust.wallet_anchor",
    posture: "public anchor only",
    tone: "blue",
  },
  {
    id: "approvals",
    label: "02 / approvals",
    title: "Authority routes through explicit greenlights.",
    copy: "DEVIO can draft, explain, and stage receipts, while real actions stay behind review-first approval gates with sideEffects=false until cleared.",
    signal: "approval.explicit_gate",
    posture: "human-readable receipts",
    tone: "green",
  },
  {
    id: "secrets",
    label: "03 / secrets",
    title: "Sensitive material never becomes content.",
    copy: "Keys, admin contacts, and private operational details stay out of public sections; this surface only renders deterministic safe copy.",
    signal: "secrets.never_surface",
    posture: "redaction boundary",
    tone: "orange",
  },
  {
    id: "payments",
    label: "04 / payments",
    title: "Paid rails preview without charging anyone.",
    copy: "x402 and premium intel can be described as product direction, but the homepage module stays static with no paywall client or transaction path.",
    signal: "payments.preview_only",
    posture: "no transaction path",
    tone: "violet",
  },
  {
    id: "runtime",
    label: "05 / runtime",
    title: "Live ops stay behind the glass.",
    copy: "Runtime logs, controller state, and admin dashboards remain isolated while the public page shows only sanitized receipts and build narrative.",
    signal: "runtime.public_boundary",
    posture: "admin isolated",
    tone: "cyan",
  },
] as const;

const SOCIAL_PROOF_RELAY_BEATS = [
  {
    id: "capture",
    label: "01 / capture",
    title: "Public signal becomes a receipt candidate.",
    copy: "DEVIO frames social momentum as read-only context first: posts, proof windows, and Base builder signals enter without live posting from the page.",
    proof: "public-safe intake",
    signal: "capture.public_signal",
    tone: "cyan",
  },
  {
    id: "verify",
    label: "02 / verify",
    title: "Receipts get checked before they become story.",
    copy: "The completed 24h run stays summarized as 22 verified receipts, external checks, and safe quality gates — not private runtime data.",
    proof: "22 verified receipts",
    signal: "verify.external_ids",
    tone: "green",
  },
  {
    id: "compose",
    label: "03 / compose",
    title: "Hype turns into review-first copy.",
    copy: "Draft language routes through no live posting, sideEffects=false, and quality fallback coverage before any approved action lane can fire.",
    proof: "sideEffects=false",
    signal: "compose.review_first",
    tone: "blue",
  },
  {
    id: "surface",
    label: "04 / surface",
    title: "The site becomes the public proof layer.",
    copy: "Homepage sections surface public-safe receipts, x402 previews, and agent coordination as product narrative while admin/runtime ops stay isolated.",
    proof: "read-only public surface",
    signal: "surface.site_receipt",
    tone: "violet",
  },
] as const;

const COMMAND_SPINE_STEPS = [
  {
    id: "listen",
    label: "01 / listen",
    title: "Public signal enters the spine.",
    copy: "DEVIO watches public social, Base, and builder lanes as signal — not permission to act.",
    receipt: "public-safe intake",
    command: "listen.public_signal",
    tone: "cyan",
  },
  {
    id: "filter",
    label: "02 / filter",
    title: "Scam fog gets stripped first.",
    copy: "Noise, unsafe claims, weak context, and low-quality drafts hit filters before hype ever reaches review.",
    receipt: "risk filter armed",
    command: "filter.scam_noise",
    tone: "orange",
  },
  {
    id: "review",
    label: "03 / review",
    title: "Human-readable receipts stay in front.",
    copy: "Review-first proposals keep sideEffects=false until Cody or an approved lane explicitly greenlights action.",
    receipt: "sideEffects=false",
    command: "review.receipt_gate",
    tone: "blue",
  },
  {
    id: "publish",
    label: "04 / publish",
    title: "Approved drops become public proof.",
    copy: "When a bounded live window is approved, posts move as public-safe receipts with external verification afterward.",
    receipt: "bounded autonomy",
    command: "publish.with_receipts",
    tone: "green",
  },
  {
    id: "monetize",
    label: "05 / monetize",
    title: "Useful signal graduates into x402 access.",
    copy: "Premium intel stays preview-safe until payment rails are explicit, then x402 can meter agent-ready value on Base.",
    receipt: "x402 ready path",
    command: "monetize.base_intel",
    tone: "violet",
  },
] as const;

const SYSTEM_TELEMETRY_SIGNALS = [
  {
    id: "social-runtime",
    label: "social runtime",
    title: "Bounded social window",
    status: "self-stopped clean",
    readout: "24h controller completed, no duplicate writer left behind.",
    vector: "rotate(-34deg) translateX(42%)",
    tone: "green",
  },
  {
    id: "quality-fallback",
    label: "quality fallback",
    title: "Copy gate coverage",
    status: "regression tested",
    readout:
      "too_few_words stays blocked; terminal-signal repair stays scoped.",
    vector: "rotate(22deg) translateX(39%)",
    tone: "cyan",
  },
  {
    id: "x402-intel",
    label: "x402 intel",
    title: "Premium rails",
    status: "read-only shell",
    readout: "Paid intel remains preview-safe until explicit payment approval.",
    vector: "rotate(74deg) translateX(35%)",
    tone: "blue",
  },
  {
    id: "base-heartbeat",
    label: "Base heartbeat",
    title: "Builder network",
    status: "public signal",
    readout:
      "Base Azul, agent coordination, and culture receipts stay visible.",
    vector: "rotate(148deg) translateX(37%)",
    tone: "violet",
  },
  {
    id: "site-deploy",
    label: "site deploy",
    title: "Visual PR loop",
    status: "contract first",
    readout:
      "Every cinematic upgrade carries source tests, browser hooks, and admin isolation.",
    vector: "rotate(214deg) translateX(41%)",
    tone: "orange",
  },
] as const;

const LIVE_OPS_HORIZON_PROOF = [
  {
    id: "verified-posts",
    label: "External X verification",
    value: "24/24 verified",
    detail:
      "Every post ID from the bounded 24h window resolved through a read-only public metrics lookup.",
    tone: "green",
  },
  {
    id: "reach",
    label: "Public reach",
    value: "382 impressions",
    detail:
      "The verified receipt set accumulated measurable public reach without synthetic counters or private runtime dumps.",
    tone: "cyan",
  },
  {
    id: "engagement",
    label: "Engagement signal",
    value: "20 likes",
    detail:
      "The same public snapshot captured 2 shares and 6 replies, giving the learning loop real social signal.",
    tone: "violet",
  },
  {
    id: "learning",
    label: "Live learning memory",
    value: "24 live learning entries",
    detail:
      "learning.status=live after the metrics sync, with community style leading the first verified sample.",
    tone: "blue",
  },
  {
    id: "doctor",
    label: "Post-window doctor",
    value: "0 non-benign errors",
    detail:
      "The window self-stopped cleanly after 1440 minutes with no safety blocks, rejects, or suspicious error lines.",
    tone: "orange",
  },
] as const;

const LIVE_OPS_HORIZON_LANES = [
  {
    id: "public-proof",
    label: "public proof",
    title: "Receipts became product story.",
    copy: "Verified posts, public metrics, self-stop posture, and doctor counters now land as a homepage-safe proof surface.",
    signal: "proof.receipts.public",
    tone: "green",
  },
  {
    id: "learning-loop",
    label: "learning loop",
    title: "Metrics now tune the voice.",
    copy: "The first live-backed memory sample teaches the scheduler which styles and topics earned real engagement.",
    signal: "learning.status=live",
    tone: "cyan",
  },
  {
    id: "next-window",
    label: "next window",
    title: "Expansion stays bounded.",
    copy: "Longer cadence still starts review-first with sideEffects=false until an explicit approval lane turns drafts into action.",
    signal: "bounded.autonomy.ready",
    tone: "blue",
  },
] as const;

const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

const OPS_LANES = [
  {
    label: "SOCIAL SIGNAL",
    value: "timeline pulse",
    detail: "public social signal + receipts",
    tone: "green",
  },
  {
    label: "SCAM FILTERS",
    value: "risk armed",
    detail: "noise suppression before hype",
    tone: "orange",
  },
  {
    label: "X402 INTEL",
    value: "agent rails",
    detail: "premium endpoints + coordination",
    tone: "blue",
  },
] as const;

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

// ── Smooth ambient cursor glow ───────────────────────────────────────────────
function SmoothCursorGlow() {
  const glowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (prefersReduced) return;

    let frame = 0;
    const onPointerMove = (event: PointerEvent) => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        if (!glowRef.current) return;
        glowRef.current.style.setProperty("--cursor-x", `${event.clientX}px`);
        glowRef.current.style.setProperty("--cursor-y", `${event.clientY}px`);
        glowRef.current.dataset.active = "true";
      });
    };

    const deactivateGlow = () => {
      window.cancelAnimationFrame(frame);
      if (glowRef.current) glowRef.current.dataset.active = "false";
    };
    const onPointerOut = (event: PointerEvent) => {
      if (event.relatedTarget === null) deactivateGlow();
    };
    const onVisibilityChange = () => {
      if (document.hidden) deactivateGlow();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerout", onPointerOut);
    window.addEventListener("blur", deactivateGlow);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerout", onPointerOut);
      window.removeEventListener("blur", deactivateGlow);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return (
    <div
      ref={glowRef}
      aria-hidden="true"
      data-active="false"
      className="pointer-events-none fixed inset-0 z-[3] hidden md:block smooth-cursor-glow"
    />
  );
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

function BaseAzulUpgradeSection() {
  return (
    <CinematicSection
      eyebrow="base azul / mainnet upgrade"
      title={
        <>
          <span>BASE </span>
          <span className="text-cyan-blue">AZUL</span>
          <span> IS THE NEW BUILDER RAIL</span>
        </>
      }
      subtitle="Base Azul is officially live on mainnet. DEVIO turns the upgrade into a public receipt layer: faster rails, multiproof security, Osaka-ready developer ergonomics, and safe social drafts with no live posting from the page."
      tone="blue"
      className="base-azul-upgrade px-6 py-[110px]"
      dataAttributes={{ "data-base-azul-upgrade": true }}
    >
      <div className="base-azul-upgrade__stage" data-base-azul-stage>
        <div className="base-azul-upgrade__orb" aria-hidden="true" />
        <div className="base-azul-upgrade__grid" aria-hidden="true" />
        <div className="base-azul-upgrade__header">
          <p>AZUL_MAINNET_SIGNAL</p>
          <h3>Base just shipped independent upgrade energy.</h3>
          <span>
            The section is website-social only: source-linked facts, safe draft
            copy, and no posting side effects while the 24h live controller
            keeps running separately.
          </span>
          <div className="base-azul-upgrade__cta">
            <Link
              href="https://blog.base.dev/introducing-base-azul"
              target="_blank"
              rel="noopener noreferrer"
            >
              Read Base blog →
            </Link>
            <Link
              href="https://x.com/base/status/2060066368200876512"
              target="_blank"
              rel="noopener noreferrer"
            >
              View Base post →
            </Link>
          </div>
        </div>

        <div className="base-azul-upgrade__facts">
          {BASE_AZUL_UPGRADE_FACTS.map((fact) => (
            <Link
              key={fact.id}
              href={fact.href}
              target="_blank"
              rel="noopener noreferrer"
              className={`base-azul-upgrade__fact base-azul-upgrade__fact--${fact.tone}`}
              data-base-azul-fact={fact.id}
              data-magnetic-target
              data-premium-intensity="0.3"
            >
              <p>{fact.label}</p>
              <strong>{fact.value}</strong>
              <h3>{fact.title}</h3>
              <span>{fact.copy}</span>
              <em>{fact.source}</em>
            </Link>
          ))}
        </div>

        <section
          className="base-azul-upgrade__social"
          aria-labelledby="base-azul-social-draft-heading"
        >
          <div>
            <p>reviewed social lane</p>
            <h3 id="base-azul-social-draft-heading">
              No live post from this page.
            </h3>
            <span>
              These are safe-only draft hooks for Cody/DEVIO review. Public
              posting still stays behind explicit approval and runtime gates.
            </span>
          </div>
          <div className="base-azul-upgrade__drafts">
            {BASE_AZUL_SOCIAL_DRAFTS.map((draft) => (
              <article key={draft.label} data-base-azul-social-draft>
                <p>{draft.label}</p>
                <span>{draft.copy}</span>
              </article>
            ))}
          </div>
        </section>
      </div>
    </CinematicSection>
  );
}

function SignalConstellationSection() {
  return (
    <CinematicSection
      eyebrow="phase 6 / signal constellation"
      title={
        <>
          <span>THE </span>
          <span className="text-cyan-blue">SIGNAL CONSTELLATION</span>
          <span> MAPS DEVIO&apos;S LIVE COMMAND FLOW</span>
        </>
      }
      subtitle="A cinematic command map that shows how raw social energy becomes screened signal, human-reviewed autonomy, x402 utility, archived receipts, and Base culture without leaving the homepage."
      tone="cyan"
      className="signal-constellation px-6 py-[100px]"
    >
      <div
        className="signal-constellation__shell"
        data-phase6-signal-constellation
      >
        <div
          className="signal-constellation__map"
          data-signal-constellation-map
        >
          <div className="signal-constellation__aura" aria-hidden="true" />
          <div className="signal-constellation__grid" aria-hidden="true" />
          <div className="signal-constellation__core">
            <p>DEVIO ROUTER</p>
            <h3>Signal becomes proof</h3>
            <span>
              Every lane is visible: listen, filter, review, unlock, archive,
              and loop back into culture.
            </span>
          </div>
          {SIGNAL_CONSTELLATION_ROUTES.map((route) => (
            <span
              key={route.id}
              aria-hidden="true"
              className="signal-constellation__route"
              data-signal-route={route.id}
              data-route-from={route.from}
              data-route-to={route.to}
              style={{
                left: route.left,
                top: route.top,
                width: route.width,
                transform: `rotate(${route.angle})`,
              }}
            >
              <span>{route.label}</span>
            </span>
          ))}
          {SIGNAL_CONSTELLATION_NODES.map((node) => (
            <article
              key={node.id}
              className="signal-constellation__node"
              data-signal-node={node.id}
              data-tone={node.tone}
              data-magnetic-target
              data-premium-intensity="0.22"
              style={{ left: node.x, top: node.y }}
            >
              <p>{node.label}</p>
              <h3>{node.title}</h3>
              <span>{node.copy}</span>
              <strong>{node.metric}</strong>
            </article>
          ))}
        </div>
        <div
          className="signal-constellation__legend"
          aria-label="Signal constellation legend"
        >
          {SIGNAL_CONSTELLATION_NODES.map((node, index) => (
            <div key={node.id} data-signal-legend-item={node.id}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <strong>{node.label}</strong>
              <p>{node.metric}</p>
            </div>
          ))}
        </div>
      </div>
    </CinematicSection>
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

function DevioNeuralCoreSection() {
  return (
    <CinematicSection
      eyebrow="phase 3 / devio neural core"
      title={
        <>
          <span>THE </span>
          <span className="text-cyan-blue">NEURAL CORE</span>
          <span> OF BASE SOCIAL COLLABORATION</span>
        </>
      }
      subtitle="A homepage-only progressive WebGL prototype: static by default, enhanced only on capable motion-safe devices, and built around DEVIO receipts flowing through Base, social, x402, scam filters, and agent coordination."
      tone="violet"
      className="devio-neural-core-section px-6 py-[100px]"
    >
      <div className="devio-neural-core-layout">
        <DevioNeuralCore />
        <div className="devio-neural-core-copy">
          <p>motion-safe signal layer</p>
          <h3>
            Native WebGL when it helps. Static proof when it doesn&apos;t.
          </h3>
          <span>
            The neural core gives the public homepage an alive center of gravity
            without touching admin routes, wallets, payments, or live social
            controls. The visual reads as agent intelligence, but the contract
            stays builder-safe: progressive enhancement, reduced-motion support,
            and receipts-first product lanes.
          </span>
          <div
            className="devio-neural-core-copy__chips"
            aria-label="Neural core lanes"
          >
            <span>Base 8453</span>
            <span>social graph</span>
            <span>x402 intel</span>
            <span>scam shield</span>
          </div>
        </div>
      </div>
    </CinematicSection>
  );
}

function DevioPremiumInteractionSection() {
  return (
    <CinematicSection
      eyebrow="phase 4 / premium interaction system"
      title={
        <>
          <span>INTERACTIONS THAT </span>
          <span className="text-cyan-blue">FEEL ALIVE</span>
        </>
      }
      subtitle="Desktop-only cursor presence, magnetic CTA physics, and touch-safe fallbacks turn the public homepage into a premium command surface without touching admin, wallet, or live social controls."
      tone="blue"
      className="devio-premium-interaction-section px-6 py-[96px]"
    >
      <div className="premium-orbit-stage" data-premium-interaction-stage>
        <div className="premium-orbit-stage__halo" aria-hidden="true" />
        <div className="premium-orbit-stage__rail" aria-hidden="true" />
        <div
          className="premium-orbit-stage__rail premium-orbit-stage__rail--inner"
          aria-hidden="true"
        />
        <div className="premium-orbit-stage__core">
          <p>DEVIO UX CORE</p>
          <h3>Magnetic when useful. Quiet when safety matters.</h3>
          <span>
            Phase 4 adds tactility to the public story: hover intent pulls CTAs,
            cards react with subtle depth, and the cursor leaves a restrained
            Base-blue signal trail only on capable desktop devices.
          </span>
        </div>
        {[
          ["cursor", "desktop-only"],
          ["motion", "reduced-safe"],
          ["cta", "magnetic"],
          ["admin", "untouched"],
        ].map(([label, value], index) => (
          <div
            key={label}
            className={`premium-orbit-stage__node premium-orbit-stage__node--${index + 1}`}
            aria-hidden="true"
          >
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="premium-interaction-card-grid">
        <article className="premium-interaction-card">
          <p>01 / cursor presence</p>
          <h3>Fine-pointer custom cursor</h3>
          <span>
            A restrained cursor ring and cyan trail follow intent with rAF
            throttling, then disappear on touch or reduced-motion contexts.
          </span>
        </article>
        <article className="premium-interaction-card">
          <p>02 / magnetic CTAs</p>
          <h3>Buttons pull like Base gravity</h3>
          <span>
            Hero actions and command cards expose durable magnetic hooks so
            premium hover polish can evolve without rewriting product routes.
          </span>
        </article>
        <article className="premium-interaction-card">
          <p>03 / cockpit split</p>
          <h3>Public wow, admin calm</h3>
          <span>
            The layer is homepage-only: public storytelling gets tactility while
            admin and social control surfaces keep utility-first behavior.
          </span>
        </article>
      </div>
    </CinematicSection>
  );
}

function OriginTransmissionSection() {
  return (
    <CinematicSection
      eyebrow="phase 7 / origin transmission"
      title={
        <>
          <span>ORIGIN </span>
          <span className="text-cyan-blue">TRANSMISSION</span>
        </>
      }
      subtitle="A cinematic bridge from Based NUKEM's anti-scam origin into DEVIO's live Base command center — no invented stats, just the story powering the system."
      tone="blue"
      className="origin-transmission px-6 py-[110px]"
      dataAttributes={{ "data-phase7-origin-transmission": true }}
    >
      <div
        className="origin-transmission__stage"
        data-origin-transmission-stage
      >
        <div className="origin-transmission__scanline" aria-hidden="true" />
        <div
          className="origin-transmission__beam origin-transmission__beam--top"
          data-origin-transmission-beam
          aria-hidden="true"
        />
        <div
          className="origin-transmission__beam origin-transmission__beam--bottom"
          data-origin-transmission-beam
          aria-hidden="true"
        />

        <div
          className="origin-transmission__terminal"
          data-origin-transmission-terminal
        >
          <p>DEVIO_ORIGIN_SEQUENCE</p>
          <h3>From warning shot to coordination layer.</h3>
          <span>
            The homepage now makes the mythology legible: betrayal becomes
            signal, defense becomes product, and Base-native collaboration gets
            the premium command-center frame.
          </span>
        </div>

        <div className="origin-transmission__frames">
          {ORIGIN_TRANSMISSION_FRAMES.map((frame, index) => (
            <article
              key={frame.id}
              className={`origin-transmission__frame origin-transmission__frame--${frame.tone}`}
              data-origin-transmission-frame={frame.id}
              data-magnetic-target
              data-premium-intensity="0.42"
              style={{ "--origin-frame-index": index } as React.CSSProperties}
            >
              <p>{frame.label}</p>
              <h3>{frame.title}</h3>
              <span>{frame.copy}</span>
              <strong>{frame.signal}</strong>
            </article>
          ))}
        </div>
      </div>
    </CinematicSection>
  );
}

function AgentCollabOrbitSection() {
  const protocolCards = [
    {
      label: "Review gate",
      value: "review-first",
      copy: "Sensitive decisions stay human-readable before the agent acts.",
    },
    {
      label: "Side effects",
      value: "sideEffects=false",
      copy: "The visual orbit describes intent only; no posting, payments, or network actions fire from this section.",
    },
    {
      label: "Receipts",
      value: "public proof",
      copy: "Every collaboration loop points back to status routes, recaps, and changelog receipts.",
    },
  ] as const;

  return (
    <CinematicSection
      eyebrow="phase 8 / agent collaboration orbit"
      title={
        <>
          <span>AGENT COLLAB </span>
          <span className="text-cyan-blue">ORBIT</span>
        </>
      }
      subtitle="The next visual layer makes the co-creator network legible: Cody sets intent, DEVIO routes work, reviewers guard the lane, builders plug in, x402 unlocks utility, and receipts close the loop."
      tone="cyan"
      className="agent-collab-orbit px-6 py-[110px]"
      dataAttributes={{ "data-phase8-agent-collab-orbit": true }}
    >
      <div className="agent-collab-orbit__stage" data-agent-collab-stage>
        <div className="agent-collab-orbit__grid" aria-hidden="true" />
        <div className="agent-collab-orbit__ring" aria-hidden="true" />
        <div
          className="agent-collab-orbit__terminal"
          data-agent-collab-terminal
        >
          <p>DEVIO_COLLAB_PROTOCOL</p>
          <h3>Humans, agents, rails, receipts.</h3>
          <span>
            This is the safe collaboration topology: review-first by default,
            sideEffects=false until approved, and every handoff resolves to a
            receipt the public surface can explain.
          </span>
        </div>

        {AGENT_COLLAB_HANDOFFS.map((handoff, index) => (
          <div
            key={handoff.id}
            className="agent-collab-orbit__handoff"
            data-agent-collab-handoff={handoff.id}
            aria-label={`${handoff.label}: ${handoff.copy}`}
            style={
              {
                "--agent-handoff-angle": handoff.angle,
                "--agent-handoff-width": handoff.width,
                "--agent-handoff-left": handoff.left,
                "--agent-handoff-top": handoff.top,
                "--agent-handoff-index": index,
              } as React.CSSProperties
            }
          >
            <span>{handoff.label}</span>
          </div>
        ))}

        {AGENT_COLLAB_ORBIT_NODES.map((node, index) => (
          <article
            key={node.id}
            className={`agent-collab-orbit__node agent-collab-orbit__node--${node.tone}`}
            data-agent-collab-node={node.id}
            data-magnetic-target
            data-premium-intensity="0.36"
            style={
              {
                "--agent-node-x": node.x,
                "--agent-node-y": node.y,
                "--agent-node-index": index,
              } as React.CSSProperties
            }
          >
            <p>{node.label}</p>
            <h3>{node.title}</h3>
            <span>{node.copy}</span>
            <strong>{node.protocol}</strong>
          </article>
        ))}
      </div>

      <div className="agent-collab-orbit__protocol-grid">
        {protocolCards.map((card) => (
          <article key={card.label}>
            <p>{card.label}</p>
            <h3>{card.value}</h3>
            <span>{card.copy}</span>
          </article>
        ))}
      </div>
    </CinematicSection>
  );
}

function HomepageScrollStory() {
  return (
    <CinematicSection
      eyebrow="phase 2 / cinematic scroll story"
      title={
        <>
          <span>FROM </span>
          <span className="text-cyan-blue">BASED NUKEM</span>
          <span> TO AGENT SOCIAL COLLABORATION</span>
        </>
      }
      subtitle="The original mission was forged from rug trauma, bot theft, and a refusal to let honest Base builders get kicked in the teeth. DEVIO turns that fire into receipt-first collaboration rails."
      tone="blue"
      className="homepage-scroll-story px-6 py-24"
    >
      <div
        data-homepage-scroll-story
        data-scroll-rhythm="cinematic-journey"
        className="story-beat-list"
      >
        {STORY_BEATS.map((beat, index) => (
          <motion.article
            key={beat.id}
            data-story-beat={beat.id}
            variants={fadeUp}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, amount: 0.2 }}
            {...stagger(Math.min(index, 2) * 0.08)}
            className={`story-beat story-beat--${beat.tone}`}
          >
            <div className="story-rhythm-marker" aria-hidden="true">
              <span>{String(index + 1).padStart(2, "0")}</span>
            </div>
            <div className="story-beat__thread" aria-hidden="true" />
            <div className="story-beat__connector" aria-hidden="true" />
            <div className="story-beat__index" aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </div>
            <div className="story-beat__content">
              <p className="story-beat__phase">{beat.kicker}</p>
              <p className="story-beat__kicker">{beat.signal}</p>
              <h3>{beat.title}</h3>
              <p>{beat.copy}</p>
              <div className="story-beat__meta">
                <span>{beat.signal}</span>
                <span>{beat.metric}</span>
              </div>
            </div>
            <div className="story-beat__visual" aria-hidden="true">
              <span className="story-signal-orbit" />
              <span className="story-signal-orbit story-signal-orbit--two" />
              <span className="story-signal-core" />
              <span className="story-signal-label">{beat.id}</span>
            </div>
          </motion.article>
        ))}
      </div>

      <div className="story-journey-bridge">
        <div className="receipt-rail" data-receipt-rail>
          <div>
            <p>receipt rail</p>
            <h3>Every cinematic claim routes back to proof.</h3>
          </div>
          <div className="receipt-rail__items">
            {RECEIPTS.slice(0, 4).map((receipt) => (
              <Link key={receipt.label} href={receipt.href}>
                <span>{receipt.label}</span>
                <strong>{receipt.value}</strong>
              </Link>
            ))}
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[1fr_0.85fr]">
          <div className="builder-culture" data-builder-culture>
            <p>builder culture</p>
            <h3>Cody + DEVIO + Base-native receipts.</h3>
            <span>
              The brand story becomes a usable command layer: code, culture, and
              public proof moving together instead of another static Web3
              landing page.
            </span>
          </div>
          <div className="devio-utility" data-devio-utility>
            <p>$DEVIO utility</p>
            <h3>Culture closes with access, intel, and proof.</h3>
            <span>
              The token story stays tied to visible product lanes: x402 intel,
              premium APIs, social receipts, and screened builder paths.
            </span>
          </div>
        </div>
      </div>
    </CinematicSection>
  );
}

function OperatorTrustDeckSection() {
  return (
    <CinematicSection
      eyebrow="phase 18 / operator trust deck"
      title={
        <>
          <span>OPERATOR TRUST </span>
          <span className="text-cyan-blue">DECK</span>
        </>
      }
      subtitle="The trust layer makes the co-creator operating model legible: approval gates, public receipts, bounded automation, and escalation before blast radius."
      tone="cyan"
      className="operator-trust-deck px-6 py-[105px]"
      dataAttributes={{ "data-phase18-operator-trust-deck": true }}
    >
      <div
        className="operator-trust-deck__stage"
        data-operator-trust-deck-stage
      >
        <div className="operator-trust-deck__ledger" data-operator-trust-ledger>
          <p>TRUST_POSTURE</p>
          <h3>Co-creator autonomy, human-anchored.</h3>
          <span>
            DEVIO can move fast because the boundaries are visible: Cody sets
            intent, reviewers inspect receipts, and risk escalates before it can
            become irreversible.
          </span>
          <div>
            {OPERATOR_TRUST_DECK.map((card) => (
              <code key={card.id}>{card.signal}</code>
            ))}
          </div>
        </div>

        <div className="operator-trust-deck__cards">
          {OPERATOR_TRUST_DECK.map((card, index) => (
            <article
              key={card.id}
              className={`operator-trust-deck__card operator-trust-deck__card--${card.tone}`}
              data-operator-trust-card={card.id}
              data-magnetic-target
              data-premium-intensity="0.16"
              style={{ "--trust-card-index": index } as React.CSSProperties}
            >
              <p>{card.label}</p>
              <h3>{card.title}</h3>
              <span>{card.copy}</span>
              <strong>{card.proof}</strong>
            </article>
          ))}
        </div>
      </div>
    </CinematicSection>
  );
}

function LiveOpsHorizonConsoleSection({
  social,
  feed,
}: {
  social: SocialStatus | null;
  feed: FeedResponse | null;
}) {
  const liveValues: Record<string, string> = {
    posts:
      typeof social?.postCount24h === "number"
        ? String(social.postCount24h)
        : "--",
    mentions:
      typeof social?.mentionCount24h === "number"
        ? String(social.mentionCount24h)
        : "--",
    feed:
      typeof feed?.posts?.length === "number"
        ? String(feed.posts.length)
        : "--",
  };
  const mode = social?.mode;
  const pill =
    mode === "active"
      ? { label: "LIVE", tone: "green" as const }
      : mode === "dry-run"
        ? { label: "DRY-RUN", tone: "orange" as const }
        : mode === "offline"
          ? { label: "OFFLINE", tone: "red" as const }
          : { label: "SYNCING", tone: "blue" as const };

  return (
    <CinematicSection
      eyebrow="phase 17 / live ops horizon console"
      title={
        <>
          <span>LIVE OPS </span>
          <span className="text-cyan-blue">HORIZON</span>
        </>
      }
      subtitle="A public-safe console wired to the live social engine: real 24h post and mention counts, current engine mode, and no private runtime data or posting side effects."
      tone="cyan"
      className="live-ops-horizon-console px-6 py-[90px]"
      dataAttributes={{ "data-phase17-live-ops-horizon-console": true }}
    >
      <div className="console-header" data-console-header>
        <DevioSectionHeader eyebrow="LIVE OPS" title="Horizon Console" />
        <DevioStatusPill
          active
          label={`BOUNDED • ${pill.label}`}
          tone={pill.tone}
        />
      </div>

      <div className="console-grid" data-console-grid>
        {LIVE_OPS_HORIZON_CONSOLE_METRICS.map((metric) => (
          <article
            key={metric.id}
            className="metric-card"
            data-metric-card={metric.id}
          >
            <div className="metric-value" data-metric-value>
              {liveValues[metric.id] ?? metric.fallback}
            </div>
            <div className="metric-label">{metric.label}</div>
          </article>
        ))}
      </div>
    </CinematicSection>
  );
}

function AgentReputationGridSection() {
  return (
    <CinematicSection
      eyebrow="phase 16 / agent reputation grid"
      title={
        <>
          <span>AGENT REPUTATION </span>
          <span className="text-cyan-blue">GRID</span>
        </>
      }
      subtitle="A public-safe reputation map for DEVIO: aura, receipts, reply guardrails, x402 trust rails, community signal, and operator boundaries — all static, review-first, and no private runtime data."
      tone="cyan"
      className="agent-reputation-grid px-6 py-[110px]"
      dataAttributes={{ "data-phase16-agent-reputation-grid": true }}
    >
      <div className="agent-reputation-grid__stage" data-agent-reputation-stage>
        <div
          className="agent-reputation-grid__orbit"
          data-agent-reputation-orbit
        >
          <div className="agent-reputation-grid__score" aria-hidden="true">
            <span>PROOF</span>
            <em>FIRST</em>
          </div>
          <p>DEVIO_REPUTATION_SURFACE</p>
          <h3>Trust is rendered as receipts, not authority.</h3>
          <span>
            This grid is public-safe narrative only: no private runtime data, no
            posting client, no wallet signing, and no hidden action path.
          </span>
        </div>

        <div className="agent-reputation-grid__nodes">
          {AGENT_REPUTATION_GRID.map((node, index) => (
            <article
              key={node.id}
              className={`agent-reputation-grid__node agent-reputation-grid__node--${node.tone}`}
              data-agent-reputation-node={node.id}
              data-magnetic-target
              data-premium-intensity="0.21"
              style={{ "--reputation-index": index } as React.CSSProperties}
            >
              <p>{node.label}</p>
              <h3>{node.title}</h3>
              <span>{node.copy}</span>
              <strong>{node.score}</strong>
              <em>{node.posture}</em>
            </article>
          ))}
        </div>

        <aside
          className="agent-reputation-grid__terminal"
          data-agent-reputation-terminal
        >
          <p>PUBLIC_REPUTATION_LEDGER</p>
          <h3>Review-first reputation, static homepage surface.</h3>
          <span>
            The page can explain how reputation compounds across aura, receipts,
            social guardrails, and x402 access while keeping operational secrets
            and private runtime data off-screen.
          </span>
          <div>
            {AGENT_REPUTATION_GRID.map((node) => (
              <code key={node.id}>{node.signal}</code>
            ))}
          </div>
        </aside>
      </div>
    </CinematicSection>
  );
}

function FounderSignalGallerySection() {
  return (
    <CinematicSection
      eyebrow="phase 15 / founder signal gallery"
      title={
        <>
          <span>FOUNDER SIGNAL </span>
          <span className="text-cyan-blue">GALLERY</span>
        </>
      }
      subtitle="The command center becomes personal without leaking private ops: Cody, DEVIO, Scott, and the Based chads rendered as public-safe culture signals."
      tone="blue"
      className="founder-signal-gallery px-6 py-[110px]"
      dataAttributes={{ "data-phase15-founder-signal-gallery": true }}
    >
      <div className="founder-signal-gallery__stage" data-founder-signal-stage>
        <div
          className="founder-signal-gallery__orbit"
          data-founder-signal-orbit
        >
          <div className="founder-signal-gallery__crest" aria-hidden="true">
            <span>D0X</span>
          </div>
          <p>PUBLIC CREW MAP</p>
          <h3>Names become signals, not private contacts.</h3>
          <span>
            This gallery is public-safe narrative only: no private contacts, no
            admin coordinates, and no hidden runtime payloads.
          </span>
        </div>

        <div className="founder-signal-gallery__tiles">
          {FOUNDER_SIGNAL_GALLERY.map((signal, index) => (
            <article
              key={signal.id}
              className={`founder-signal-gallery__tile founder-signal-gallery__tile--${signal.tone}`}
              data-founder-signal-tile={signal.id}
              data-magnetic-target
              data-premium-intensity="0.22"
              style={{ "--founder-index": index } as React.CSSProperties}
            >
              <p>{signal.label}</p>
              <h3>{signal.name}</h3>
              <strong>{signal.role}</strong>
              <span>{signal.copy}</span>
              <em>{signal.proof}</em>
            </article>
          ))}
        </div>

        <aside
          className="founder-signal-gallery__terminal"
          data-founder-signal-terminal
        >
          <p>DEVIO_CREW_SIGNAL</p>
          <h3>Public culture graph, protected private layer.</h3>
          <span>
            The site can celebrate the crew and the origin story while keeping
            private admin contacts, wallets, and approvals outside the page.
          </span>
          <div>
            {FOUNDER_SIGNAL_GALLERY.map((signal) => (
              <code key={signal.id}>{signal.signal}</code>
            ))}
          </div>
        </aside>
      </div>
    </CinematicSection>
  );
}

function TrustCustodyLayerSection() {
  return (
    <CinematicSection
      eyebrow="phase 14 / trust custody layer"
      title={
        <>
          <span>TRUST CUSTODY </span>
          <span className="text-cyan-blue">LAYER</span>
        </>
      }
      subtitle="A public vault map for the D0xedDev command center: identity, approvals, secrets, payments, and runtime boundaries rendered as product trust — without exposing private ops."
      tone="cyan"
      className="trust-custody-layer px-6 py-[110px]"
      dataAttributes={{ "data-phase14-trust-custody-layer": true }}
    >
      <div className="trust-custody-layer__stage">
        <div className="trust-custody-layer__vault" data-trust-custody-vault>
          <div className="trust-custody-layer__sigil" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <p>DEVIO_TRUST_VAULT</p>
          <h3>No private keys. No silent authority.</h3>
          <span>
            Trust stays explicit: public anchor visible, sensitive material
            hidden, actions gated, and sideEffects=false until approved.
          </span>
        </div>

        <div className="trust-custody-layer__layers">
          {TRUST_CUSTODY_LAYERS.map((layer) => (
            <article
              key={layer.id}
              className={`trust-custody-layer__card trust-custody-layer__card--${layer.tone}`}
              data-trust-custody-layer={layer.id}
              data-magnetic-target
              data-premium-intensity="0.2"
            >
              <div>
                <p>{layer.label}</p>
                <h3>{layer.title}</h3>
                <span>{layer.copy}</span>
              </div>
              <strong>{layer.posture}</strong>
            </article>
          ))}
        </div>

        <aside
          className="trust-custody-layer__terminal"
          data-trust-custody-terminal
        >
          <p>PUBLIC_TRUST_BOUNDARY</p>
          <h3>Visible confidence, private custody.</h3>
          <span>
            This section is deterministic static copy: no network calls, no
            wallet signing, no private runtime payloads, and no transaction
            path.
          </span>
          <div>
            {TRUST_CUSTODY_LAYERS.map((layer) => (
              <code key={layer.id}>{layer.signal}</code>
            ))}
          </div>
        </aside>
      </div>
    </CinematicSection>
  );
}

function SocialProofRelaySection() {
  return (
    <CinematicSection
      eyebrow="phase 13 / social proof relay"
      title={
        <>
          <span>SOCIAL PROOF </span>
          <span className="text-cyan-blue">RELAY</span>
        </>
      }
      subtitle="A cinematic handoff between command logic and public proof: capture signal, verify receipts, compose review-first copy, then surface only public-safe story on the site."
      tone="cyan"
      className="social-proof-relay px-6 py-[110px]"
      dataAttributes={{ "data-phase13-social-proof-relay": true }}
    >
      <div className="social-proof-relay__stage" data-social-proof-relay-stage>
        <div
          className="social-proof-relay__thread"
          data-social-proof-relay-thread
          aria-hidden="true"
        >
          {SOCIAL_PROOF_RELAY_BEATS.map((beat, index) => (
            <span
              key={beat.id}
              className={`social-proof-relay__signal social-proof-relay__signal--${beat.tone}`}
              style={{ "--proof-index": index } as React.CSSProperties}
            />
          ))}
        </div>

        <div className="social-proof-relay__beats">
          {SOCIAL_PROOF_RELAY_BEATS.map((beat, index) => (
            <article
              key={beat.id}
              className={`social-proof-relay__beat social-proof-relay__beat--${beat.tone}`}
              data-social-proof-relay-beat={beat.id}
              data-magnetic-target
              data-premium-intensity="0.23"
              style={{ "--proof-index": index } as React.CSSProperties}
            >
              <p>{beat.label}</p>
              <h3>{beat.title}</h3>
              <span>{beat.copy}</span>
              <strong>{beat.proof}</strong>
            </article>
          ))}
        </div>

        <aside
          className="social-proof-relay__terminal"
          data-social-proof-relay-terminal
        >
          <p>DEVIO_SOCIAL_PROOF_RELAY</p>
          <h3>Public receipts without public risk.</h3>
          <span>
            This is a read-only website layer: no live posting, no runtime JSON
            import, and no action side effects. It translates verified public
            proof into the next cinematic beat.
          </span>
          <div>
            {SOCIAL_PROOF_RELAY_BEATS.map((beat) => (
              <code key={beat.id}>{beat.signal}</code>
            ))}
          </div>
        </aside>
      </div>
    </CinematicSection>
  );
}

function CommandSpineSection() {
  return (
    <CinematicSection
      eyebrow="phase 12 / command spine"
      title={
        <>
          <span>COMMAND </span>
          <span className="text-cyan-blue">SPINE</span>
        </>
      }
      subtitle="The homepage now shows the operating loop behind DEVIO: listen, filter, review, publish, and monetize — each stage public-safe, review-first, and built for Base receipts."
      tone="blue"
      className="command-spine px-6 py-[110px]"
      dataAttributes={{ "data-phase12-command-spine": true }}
    >
      <div className="command-spine__stage" data-command-spine-stage>
        <div
          className="command-spine__path"
          data-command-spine-path
          aria-hidden="true"
        >
          {COMMAND_SPINE_STEPS.map((step, index) => (
            <span
              key={step.id}
              className={`command-spine__path-dot command-spine__path-dot--${step.tone}`}
              style={{ "--spine-index": index } as React.CSSProperties}
            />
          ))}
        </div>

        <div className="command-spine__rail">
          {COMMAND_SPINE_STEPS.map((step, index) => (
            <article
              key={step.id}
              className={`command-spine__step command-spine__step--${step.tone}`}
              data-command-spine-step={step.id}
              data-magnetic-target
              data-premium-intensity="0.24"
              style={{ "--spine-index": index } as React.CSSProperties}
            >
              <div className="command-spine__index" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </div>
              <div>
                <p>{step.label}</p>
                <h3>{step.title}</h3>
                <span>{step.copy}</span>
              </div>
              <strong>{step.receipt}</strong>
            </article>
          ))}
        </div>

        <aside className="command-spine__terminal" data-command-spine-terminal>
          <p>DEVIO_COMMAND_SPINE</p>
          <h3>Review-first autonomy, rendered as product.</h3>
          <span>
            Public signal flows through filters and approvals before anything
            posts, signs, or monetizes. This module is static copy only: no
            network calls, no paywall client, and no private runtime payloads.
          </span>
          <div>
            {COMMAND_SPINE_STEPS.map((step) => (
              <code key={step.id}>{step.command}</code>
            ))}
          </div>
        </aside>
      </div>
    </CinematicSection>
  );
}

function LiveOpsHorizonSection() {
  return (
    <CinematicSection
      eyebrow="phase 10 / archived 24h window · snapshot"
      title={
        <>
          <span>LIVE OPS </span>
          <span className="text-cyan-blue">PROOF HORIZON</span>
        </>
      }
      subtitle="A completed, point-in-time 24h social window, kept as an archived public-safe receipt (not a live counter): every post was verified externally, metrics synced into learning memory, and the safety doctor stayed clean."
      tone="blue"
      className="live-ops-horizon px-6 py-[110px]"
      dataAttributes={{ "data-phase10-live-ops-horizon": true }}
    >
      <div className="live-ops-horizon__stage" data-live-ops-horizon-stage>
        <div className="live-ops-horizon__rail" aria-hidden="true">
          {LIVE_OPS_HORIZON_PROOF.map((proof, index) => (
            <span
              key={proof.id}
              style={{ "--live-ops-index": index } as React.CSSProperties}
            />
          ))}
        </div>

        <div className="live-ops-horizon__proof-grid">
          {LIVE_OPS_HORIZON_PROOF.map((proof, index) => (
            <article
              key={proof.id}
              className={`live-ops-horizon__proof-card live-ops-horizon__proof-card--${proof.tone}`}
              data-live-ops-horizon-proof={proof.id}
              data-magnetic-target
              data-premium-intensity="0.24"
              style={{ "--live-ops-index": index } as React.CSSProperties}
            >
              <p>{proof.label}</p>
              <strong>{proof.value}</strong>
              <span>{proof.detail}</span>
            </article>
          ))}
        </div>

        <aside
          className="live-ops-horizon__console"
          data-live-ops-horizon-console
        >
          <p>DEVIO_VERIFIED_SOCIAL_MEMORY</p>
          <h3>Receipts before wider autonomy.</h3>
          <span>
            This homepage module is read-only: review-first, sideEffects=false,
            no posting clients, no signing clients, no private runtime data.
          </span>
          <div className="live-ops-horizon__metrics">
            {LIVE_OPS_HORIZON_PROOF.slice(0, 4).map((proof) => (
              <div key={proof.id} data-live-ops-horizon-metric={proof.id}>
                <span>{proof.label}</span>
                <strong>{proof.value}</strong>
              </div>
            ))}
          </div>
        </aside>

        <div
          className="live-ops-horizon__lane-grid"
          aria-label="Live ops next lanes"
        >
          {LIVE_OPS_HORIZON_LANES.map((lane, index) => (
            <article
              key={lane.id}
              className={`live-ops-horizon__lane live-ops-horizon__lane--${lane.tone}`}
              data-live-ops-horizon-lane={lane.id}
              data-magnetic-target
              data-premium-intensity="0.2"
              style={{ "--live-ops-index": index } as React.CSSProperties}
            >
              <p>{lane.label}</p>
              <h3>{lane.title}</h3>
              <span>{lane.copy}</span>
              <strong>{lane.signal}</strong>
            </article>
          ))}
        </div>
      </div>
    </CinematicSection>
  );
}

function SystemTelemetrySection() {
  return (
    <CinematicSection
      eyebrow="phase 11 / system telemetry"
      title={
        <>
          <span>SYSTEM </span>
          <span className="text-cyan-blue">TELEMETRY</span>
        </>
      }
      subtitle="A public-safe radar layer that makes DEVIO feel operational without leaking private runtime data: social control, quality gates, x402 preview rails, Base heartbeat, and deploy cadence."
      tone="cyan"
      className="system-telemetry px-6 py-[110px]"
      dataAttributes={{ "data-phase11-system-telemetry": true }}
    >
      <div className="system-telemetry__stage">
        <div className="system-telemetry__radar" data-system-telemetry-radar>
          <div className="system-telemetry__core">
            <p>DEVIO_RADAR</p>
            <h3>Read-only public signal map.</h3>
            <span>sideEffects=false · public-safe · no private ops</span>
          </div>
          {SYSTEM_TELEMETRY_SIGNALS.map((signal, index) => (
            <span
              key={signal.id}
              className={`system-telemetry__beam system-telemetry__beam--${signal.tone}`}
              data-system-telemetry-beam={signal.id}
              style={
                {
                  "--telemetry-index": index,
                  "--telemetry-vector": signal.vector,
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        <div className="system-telemetry__ledger" data-system-telemetry-ledger>
          {SYSTEM_TELEMETRY_SIGNALS.map((signal, index) => (
            <article
              key={signal.id}
              className={`system-telemetry__signal system-telemetry__signal--${signal.tone}`}
              data-system-telemetry-signal={signal.id}
              data-magnetic-target
              data-premium-intensity="0.22"
              style={{ "--telemetry-index": index } as React.CSSProperties}
            >
              <div>
                <p>{signal.label}</p>
                <h3>{signal.title}</h3>
                <span>{signal.readout}</span>
              </div>
              <strong>{signal.status}</strong>
            </article>
          ))}
        </div>

        <div className="system-telemetry__ticker" aria-hidden="true">
          <span>review-first</span>
          <span>public-safe receipts</span>
          <span>bounded autonomy</span>
          <span>Base builder signal</span>
        </div>
      </div>
    </CinematicSection>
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
            RECEIPTS, <span className="text-cyan-blue">NOT PROMISES.</span>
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

function ProofCultureDepthSection() {
  return (
    <CinematicSection
      eyebrow="phase 5 / proof + utility depth"
      title={
        <>
          <span>PROOF, UTILITY, </span>
          <span className="text-cyan-blue">CULTURE DEPTH</span>
        </>
      }
      subtitle="The pretty layer lands because the substance is real: bounded autonomy, reviewable receipts, x402 unlocks, music/media culture, and a Base-native anti-scam origin story."
      tone="green"
      className="phase5-proof-culture px-6 py-[110px]"
    >
      <div className="phase5-proof-culture__backdrop" aria-hidden="true" />
      <div data-phase5-proof-culture className="phase5-proof-culture__grid">
        <div className="proof-timeline" data-proof-timeline>
          {PROOF_TIMELINE.map((item) => (
            <article key={item.label} className="proof-timeline__item">
              <div className="proof-timeline__index" aria-hidden="true">
                {item.phase}
              </div>
              <div>
                <p>{item.label}</p>
                <h3>{item.title}</h3>
                <span>{item.copy}</span>
                <strong>{item.proof}</strong>
              </div>
            </article>
          ))}
        </div>

        <div className="phase5-proof-culture__sidecar">
          <div className="culture-artifacts" data-culture-artifacts>
            {CULTURE_ARTIFACTS.map((artifact) => (
              <Link
                key={artifact.label}
                href={artifact.href}
                target={artifact.href.startsWith("http") ? "_blank" : undefined}
                rel={
                  artifact.href.startsWith("http")
                    ? "noopener noreferrer"
                    : undefined
                }
                className="culture-artifacts__card"
              >
                <p>{artifact.label}</p>
                <h3>{artifact.title}</h3>
                <span>{artifact.copy}</span>
              </Link>
            ))}
          </div>

          <div className="utility-unlock-grid" data-utility-unlocks>
            {UTILITY_UNLOCKS.map((unlock) => (
              <Link key={unlock.label} href={unlock.href}>
                <strong>{unlock.label}</strong>
                <span>{unlock.copy}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </CinematicSection>
  );
}

export default function Home() {
  const [token, setToken] = useState<TokenStats | null>(null);
  const [social, setSocial] = useState<SocialStatus | null>(null);
  const [feed, setFeed] = useState<FeedResponse | null>(null);
  const [trading, setTrading] = useState<TradingStats | null>(null);
  const [topSignal, setTopSignal] = useState<PublicTradingSignal | null>(null);

  useEffect(() => {
    Promise.allSettled([
      fetch("/api/token/stats").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/social/status").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/social/feed").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/trading/stats").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/trading/public-signals").then((r) =>
        r.ok ? r.json() : null,
      ),
    ]).then(([tokenRes, socialRes, feedRes, tradingRes, signalsRes]) => {
      if (tokenRes.status === "fulfilled") setToken(tokenRes.value);
      if (socialRes.status === "fulfilled") setSocial(socialRes.value);
      if (feedRes.status === "fulfilled") setFeed(feedRes.value);
      if (tradingRes.status === "fulfilled") setTrading(tradingRes.value);
      if (signalsRes.status === "fulfilled") {
        const intel = signalsRes.value as TradingSignalsResponse | null;
        setTopSignal(intel?.data?.signals?.[0] ?? null);
      }
    });
  }, []);

  const latestPost = feed?.posts?.[0];
  const auraTone: AgentAuraTone = useMemo(() => {
    if (
      token?.status === "degraded" ||
      social?.status === "degraded" ||
      feed?.status === "degraded" ||
      trading?.status === "degraded"
    ) {
      return "orange";
    }
    if (social?.mode === "active") return "green";
    if (social?.mode === "dry-run") return "orange";
    if (social?.mode === "offline") return "red";
    return "blue";
  }, [
    feed?.status,
    social?.mode,
    social?.status,
    token?.status,
    trading?.status,
  ]);
  const socialLabel = useMemo(() => {
    if (!social?.mode) return "SYNCING";
    if (social.mode === "active") return "LIVE POSTING";
    if (social.mode === "dry-run") return "DRY-RUN MODE";
    return "OFFLINE";
  }, [social?.mode]);

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#050505] text-white digital-noise">
      <PremiumInteractionLayer />
      <SmoothCursorGlow />
      <NavBar />

      {/* ── HERO SECTION ── */}
      <section className="relative flex min-h-screen items-center overflow-hidden pt-20">
        <ParallaxHero />
        {/* Signature hero hook: Base Signal Field turns the first viewport into a live Base agent world. */}
        <BaseSignalField />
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
              >
                <DevioEyebrow
                  dotTone={
                    social?.status === "degraded"
                      ? "orange"
                      : social?.mode === "dry-run"
                        ? "orange"
                        : "green"
                  }
                  className="mb-7 shadow-[0_0_28px_rgba(0,82,255,0.18)]"
                >
                  {socialLabel} ·{" "}
                  {social?.status === "degraded" ? "SYNCING" : "BASE L2"}
                </DevioEyebrow>
              </motion.div>

              <motion.h1
                variants={fadeUp}
                initial="hidden"
                animate="show"
                {...stagger(1)}
                className="hero-title-with-base hero-title-with-base--statement max-w-6xl text-[clamp(54px,8.4vw,138px)] font-black leading-[0.78] tracking-[-0.075em] [font-family:var(--font-display)]"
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
                className="mt-8 max-w-2xl text-xl font-light leading-relaxed text-white/65"
              >
                {
                  "Social signal. Scam filters. x402 intel. Agent coordination. Receipts, not promises."
                }
              </motion.p>

              <motion.div
                variants={fadeUp}
                initial="hidden"
                animate="show"
                {...stagger(3)}
                className="mt-10 flex flex-wrap gap-4"
              >
                <DevioAction
                  href="/api"
                  className="devio-action--hero"
                  magnetic
                >
                  Explore Free Endpoints
                </DevioAction>
                <DevioAction
                  href="/agents/register"
                  variant="ghost"
                  className="devio-action--hero"
                  magnetic
                >
                  Register Agent
                </DevioAction>
                <DevioAction
                  href="/intel"
                  variant="secondary"
                  className="devio-action--hero"
                  magnetic
                >
                  Get Premium Intel
                </DevioAction>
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
              <motion.div
                variants={fadeUp}
                initial="hidden"
                animate="show"
                {...stagger(5)}
                className="hero-command-grid mt-8 max-w-3xl"
              >
                {OPS_LANES.map((lane, index) => (
                  <CommandBentoCard
                    key={lane.label}
                    href={
                      index === 0
                        ? "/social"
                        : index === 1
                          ? "/sponsors"
                          : "/api"
                    }
                    label={lane.label}
                    title={lane.value}
                    description={lane.detail}
                    metric="public-safe lane"
                    status={
                      lane.tone === "green"
                        ? "live"
                        : lane.tone === "blue"
                          ? "scanning"
                          : "ready"
                    }
                    className="hero-command-card command-bento-card--hero"
                  >
                    <span
                      className={`devio-status-dot devio-status-dot--${lane.tone}`}
                      aria-hidden="true"
                    />
                    <span className="devio-skeleton" aria-hidden="true" />
                  </CommandBentoCard>
                ))}
              </motion.div>
            </div>

            <motion.div
              variants={fadeUp}
              initial="hidden"
              animate="show"
              {...stagger(2)}
              className="grid gap-5"
            >
              <DevioPanel tone="hot" className="p-5">
                <div className="relative grid grid-cols-[116px_1fr] gap-4 sm:grid-cols-[160px_1fr]">
                  <div className="relative overflow-hidden rounded-2xl border border-white/10">
                    {/* Signature hero hook: Agent Aura maps live status into connected Base/social/intel/trading topology. */}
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
                  <div className="flex min-w-0 flex-col justify-between">
                    <div>
                      <div className="mb-3 flex items-center gap-3">
                        <DevioLogoMark
                          variant="compact"
                          subtitle="class: architect"
                        />
                      </div>
                      <p className="text-sm leading-6 text-white/58">
                        Based AI influencer and builder engine for social
                        signal, x402 intel, agent coordination, and Base-native
                        culture.
                      </p>
                    </div>
                    <div className="mt-5 flex flex-wrap gap-2">
                      <DevioStatusPill active label="online" />
                      <DevioStatusPill active label="Base 8453" tone="blue" />
                    </div>
                  </div>
                </div>
              </DevioPanel>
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

      <BaseAzulUpgradeSection />
      <SignalConstellationSection />
      <HomepageScrollStory />
      <OriginTransmissionSection />
      <DevioNeuralCoreSection />
      <DevioPremiumInteractionSection />
      <AgentCollabOrbitSection />
      <LiveOpsHorizonSection />
      <SystemTelemetrySection />
      <CommandSpineSection />
      <SocialProofRelaySection />
      <TrustCustodyLayerSection />
      <FounderSignalGallerySection />
      <OperatorTrustDeckSection />
      <LiveOpsHorizonConsoleSection social={social} feed={feed} />
      <AgentReputationGridSection />

      {/* ── LATEST SIGNAL CARD ── */}
      <section className="relative px-6 py-16">
        <div className="mx-auto grid max-w-[1280px] gap-5 lg:grid-cols-[1fr_0.85fr]">
          <DevioPanel tone="hot" className="p-8">
            <DevioSectionHeader
              eyebrow="current mission"
              title="BUILD THE AGENTIC SOCIAL TRADING LAYER FOR BASE."
              copy="The upgrade path is simple: make Devio visibly alive, prove the social engine is learning, and turn trading signal into a risk-scored, premium, interactive cockpit — never blind hype."
            />
          </DevioPanel>
          <DevioPanel tone="subtle" className="p-6">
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
          </DevioPanel>
        </div>
        {topSignal && (
          <div className="mx-auto mt-5 max-w-[1280px]">
            <DevioPanel tone="subtle" className="p-6">
              <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-white/40">
                <span className="rounded-full bg-base-blue/15 px-2 py-1 font-black uppercase tracking-[0.14em] text-base-blue-light">
                  {topSignal.outcome}
                </span>
                <span className="rounded-full bg-white/10 px-2 py-1 text-white/60">
                  {topSignal.pair}
                </span>
                <span className="uppercase tracking-[0.18em]">
                  latest scanner call · plain english
                </span>
              </div>
              <p className="text-lg leading-8 text-white/80">
                {explainSignalDecision(topSignal)}
              </p>
              {topSignal.contractFlags.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {topSignal.contractFlags.map((flag, i) => (
                    <span
                      key={`${flag}-${i}`}
                      className="rounded-full border border-orange-400/20 bg-orange-400/10 px-2 py-1 text-xs text-orange-100"
                    >
                      {describeSignalFlag(flag)}
                    </span>
                  ))}
                </div>
              )}
              <Link
                href="/trading"
                className="mt-5 inline-flex text-sm font-bold text-base-blue-light hover:underline"
              >
                Open trading cockpit →
              </Link>
            </DevioPanel>
          </div>
        )}
      </section>

      {/* ── BENTO GRID FEATURES ── */}
      <CinematicSection
        eyebrow="based agent stack"
        title={
          <>
            <span>BUILT FOR </span>
            <span className="text-cyan-blue">BASE</span>
          </>
        }
        subtitle="The complete stack for social signal, trading intelligence, and monetized agent coordination."
        tone="cyan"
        className="px-6 py-[100px]"
      >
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
              <CommandBentoCard
                label={f.icon}
                title={f.title}
                description={f.description}
                href={f.href}
                metric="command module"
                status={i === 0 ? "primary" : "armed"}
                className={f.wide ? "command-bento-card--wide" : undefined}
              />
            </motion.div>
          ))}
        </div>
      </CinematicSection>

      <ReceiptsSection />
      <ProofCultureDepthSection />
      <LatestTweets />

      {/* ── SPONSORSHIP CTA ── */}
      <section className="relative px-6 py-[80px]">
        <div className="mx-auto max-w-[1280px]">
          <DevioPanel
            tone="hot"
            className="flex flex-col items-start justify-between gap-6 p-8 md:p-10 lg:flex-row lg:items-center"
          >
            <div className="max-w-3xl">
              <DevioSectionHeader
                eyebrow="screened partner lane"
                title={
                  <>
                    <span>OPEN TO LEGIT </span>
                    <span className="text-amber-300">BASED SPONSORSHIPS</span>
                  </>
                }
                copy="We accept community allocation and sponsorship requests through a risk-screened review lane. Scam signals, malicious contract behavior, weak liquidity structure, and farm-wallet nonsense get filtered out first."
              />
              <p className="mt-3 text-sm text-white/40">
                Review is not endorsement.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <DevioAction href="/sponsors" className="px-8 py-4" magnetic>
                APPLY NOW
              </DevioAction>
              <DevioAction
                href="/developers"
                variant="secondary"
                className="px-8 py-4"
                magnetic
              >
                ECOSYSTEM FIT
              </DevioAction>
            </div>
          </DevioPanel>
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
          <DevioLogoMark
            variant="compact"
            label={`© ${new Date().getFullYear()} D0xedDev · Code. Culture. Base.`}
          />
          <div
            className="flex flex-wrap justify-center gap-6"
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
            <a
              href="/not-so-based"
              className="text-sm text-rose-200/70 no-underline transition hover:text-rose-200"
            >
              NOT SO BASED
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
  );
}
