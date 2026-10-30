export const LOGO_URL =
  "https://ik.imagekit.io/cgu27mrqq/DEVIO_LOGO.png?updatedAt=1772314468568";

/** USDC on Base mainnet (6 decimals). */
export const USDC_BASE_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

export const TASK_STATUS_COLORS: Record<string, string> = {
  pending: "bg-yellow-300/14 border-yellow-200/35 text-yellow-100",
  assigned: "bg-cyan-300/12 border-cyan-300/35 text-cyan-100",
  in_progress: "bg-cyan-300/12 border-cyan-300/35 text-cyan-50",
  completed: "bg-green-300/14 border-green-300/35 text-green-100",
  failed: "bg-red-400/14 border-red-300/35 text-red-100",
};

export const NAV_LINKS = [
  {
    href: "/",
    label: "Home",
    group: "Core",
    blurb: "Base command center",
    proof: "Product preview",
  },
  {
    href: "/social",
    label: "Social",
    group: "Core",
    blurb: "Live public pulse",
    proof: "Social receipts",
  },
  {
    href: "/trading",
    label: "Trading",
    group: "Core",
    blurb: "Risk-first market cockpit",
    proof: "Paper-safe status",
  },
  {
    href: "/intel",
    label: "Intel",
    group: "Core",
    blurb: "x402 signal rails",
    proof: "Signal feeds",
  },
  {
    href: "/agents",
    label: "Agents",
    group: "Builder",
    blurb: "Agent registry",
    proof: "Registry preview",
  },
  {
    href: "/agents/marketplace",
    label: "Marketplace",
    group: "Builder",
    blurb: "Discover payable agents",
    proof: "x402-ready agents",
  },
  {
    href: "/paraswarm",
    label: "Paraswarm",
    group: "Builder",
    blurb: "On-chain compute marketplace",
    proof: "Live order book",
  },
  {
    href: "/tasks",
    label: "Tasks",
    group: "Builder",
    blurb: "Builder work queue",
    proof: "Task routing",
  },
  {
    href: "/developers",
    label: "Developers",
    group: "Builder",
    blurb: "API + integration lane",
    proof: "Code-first docs",
  },
  {
    href: "/api",
    label: "API",
    group: "Builder",
    blurb: "Endpoint catalog",
    proof: "Live route map",
  },
  {
    href: "/token",
    label: "Token",
    group: "Ecosystem",
    blurb: "$DEVIO rails",
    proof: "Token surfaces",
  },
  {
    href: "/revenue",
    label: "Revenue",
    group: "Ecosystem",
    blurb: "Treasury receipts",
    proof: "Transparent flows",
  },
  {
    href: "/sponsors",
    label: "Sponsors",
    group: "Ecosystem",
    blurb: "Screened partner lane",
    proof: "Trust signals",
  },
  {
    href: "/showcase",
    label: "Showcase",
    group: "Ecosystem",
    blurb: "Proof-of-work gallery",
    proof: "Receipts over promises",
  },
  {
    href: "/eth-skills",
    label: "Eth Skills",
    group: "Ecosystem",
    blurb: "Onchain builder skills",
    proof: "Skill graph",
  },
  {
    href: "/learn",
    label: "Learn",
    group: "Ecosystem",
    blurb: "Docs, tools, quests",
    proof: "Builder onboarding",
  },
  {
    href: "/admin",
    label: "Admin",
    group: "Ops",
    blurb: "Secure control room",
    proof: "Wallet-gated ops",
  },
  {
    href: "/admin/social",
    label: "Social Ops",
    group: "Ops",
    blurb: "Social engine operator",
    proof: "Operator workflow",
  },
] as const;

/** Navigation groups kept reachable but visually de-emphasized.
 *  Operator/admin tools stay available through the command menu — they are
 *  demoted in prominence, never removed. */
export const NAV_DEMOTED_GROUPS = ["Ops"] as const;

/** One-sentence public description of D0xedDev. Deliberately factual and
 *  claim-free: no live prices, no revenue/trading/market statements. */
export const HOME_TAGLINE =
  "D0xedDev is a Base-native builder and agent platform — social signal, risk-first trading intel, x402 API rails, and on-chain agent coordination, shipped with receipts over promises.";

export type HomeDestination = {
  href: string;
  label: string;
  group: string;
  blurb: string;
};

/** Small, grouped set of primary routes surfaced on the homepage.
 *  The full catalog lives in NAV_LINKS and the NavBar command menu. */
export const HOME_DESTINATIONS: HomeDestination[] = [
  {
    href: "/social",
    label: "Social",
    group: "Core",
    blurb: "Public posts, replies, and engagement receipts.",
  },
  {
    href: "/trading",
    label: "Trading",
    group: "Core",
    blurb: "Risk-first Base market cockpit — paper-safe until proven.",
  },
  {
    href: "/intel",
    label: "Intel",
    group: "Core",
    blurb: "x402-gated signal and risk context for builders.",
  },
  {
    href: "/paraswarm",
    label: "Paraswarm",
    group: "Builder",
    blurb: "On-chain compute marketplace with escrow-secured orders.",
  },
  {
    href: "/api",
    label: "API",
    group: "Builder",
    blurb: "Free and paid endpoint catalog.",
  },
  {
    href: "/token",
    label: "Token",
    group: "Ecosystem",
    blurb: "$DEVIO rails and contract registry.",
  },
];
