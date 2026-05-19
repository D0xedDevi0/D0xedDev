import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { resolve } from "path";

const CARD_PATH = resolve(process.cwd(), ".openclaw/agent-card.json");

type AgentCard = {
  schema: "openclaw/agent-card/v1";
  name: string;
  handle: string;
  description: string;
  token: {
    symbol: string;
    network: string;
    chainId: number;
  };
  wallet?: string;
  endpoint: string;
  capabilities: string[];
  pricing: {
    currency: string;
    endpoints: Record<string, string>;
  };
  social: {
    twitter: string;
    website: string;
    github: string;
  };
  version: string;
  live?: { fetched_at: string; source: "static" | "fallback" };
};

const FALLBACK_AGENT_CARD: AgentCard = {
  schema: "openclaw/agent-card/v1",
  name: "D0xed Dev",
  handle: "@d0xeddev",
  description:
    "AI social media influencer and x402 agent hub on Base L2. Scam detection, trading signals, agent collaboration, and deflationary flywheel economics.",
  token: {
    symbol: "$DEVIO",
    network: "base",
    chainId: 8453,
  },
  endpoint: "https://api.d0xeddev.com",
  capabilities: [
    "trading-signals",
    "scam-detection",
    "agent-registry",
    "social-intelligence",
    "x402-payments",
    "deflationary-flywheel",
  ],
  pricing: {
    currency: "USDC",
    endpoints: {
      "/api/hub-data": "free",
      "/api/agents": "free",
      "/api/agents/:id": "0.01",
      "/api/trading/signals": "0.01",
      "/api/trading/positions": "0.02",
      "/api/agent-intel": "0.01",
    },
  },
  social: {
    twitter: "@d0xeddev",
    website: "https://d0xeddev.com",
    github: "https://github.com/BasedNUKEM/D0XEDDEV",
  },
  version: "1.0.0",
};

function containsForbiddenPublicCardMarker(value: string): boolean {
  return [
    "${",
    "X402_PAYMENT_ADDRESS",
    ".openclaw",
    ".hermes",
    "workspace-state",
    "Failed to load",
    "CDP_API_KEY",
    ".env",
    "PRIVATE_KEY",
    "SECRET",
  ].some((forbidden) => value.includes(forbidden));
}

function publicSafeString(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  return containsForbiddenPublicCardMarker(value) ? fallback : value;
}

function publicSafeStringArray(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback;
  const safe = value.filter(
    (item): item is string =>
      typeof item === "string" && !containsForbiddenPublicCardMarker(item),
  );
  return safe.length > 0 ? safe : fallback;
}

function publicSafeStringRecord(
  value: unknown,
  fallback: Record<string, string>,
): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return fallback;
  }

  const safeEntries = Object.entries(value).filter(
    (entry): entry is [string, string] =>
      typeof entry[0] === "string" &&
      typeof entry[1] === "string" &&
      !containsForbiddenPublicCardMarker(entry[0]) &&
      !containsForbiddenPublicCardMarker(entry[1]),
  );

  return safeEntries.length > 0 ? Object.fromEntries(safeEntries) : fallback;
}

function withLiveMetadata(
  card: AgentCard,
  source: "static" | "fallback",
): AgentCard {
  return {
    ...card,
    live: { fetched_at: new Date().toISOString(), source },
  };
}

function sanitizeAgentCard(value: unknown): AgentCard | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const card = value as Partial<AgentCard>;
  if (card.schema !== "openclaw/agent-card/v1") return null;
  if (typeof card.name !== "string" || typeof card.handle !== "string") {
    return null;
  }
  if (typeof card.description !== "string" || typeof card.endpoint !== "string") {
    return null;
  }
  if (!Array.isArray(card.capabilities)) return null;
  if (!card.token || typeof card.token !== "object") return null;
  if (!card.pricing || typeof card.pricing !== "object") return null;
  if (!card.social || typeof card.social !== "object") return null;

  return {
    schema: card.schema,
    name: publicSafeString(card.name, FALLBACK_AGENT_CARD.name),
    handle: publicSafeString(card.handle, FALLBACK_AGENT_CARD.handle),
    description: publicSafeString(
      card.description,
      FALLBACK_AGENT_CARD.description,
    ),
    token: {
      symbol: publicSafeString(
        card.token.symbol,
        FALLBACK_AGENT_CARD.token.symbol,
      ),
      network: publicSafeString(
        card.token.network,
        FALLBACK_AGENT_CARD.token.network,
      ),
      chainId:
        typeof card.token.chainId === "number"
          ? card.token.chainId
          : FALLBACK_AGENT_CARD.token.chainId,
    },
    ...(typeof card.wallet === "string" &&
    !containsForbiddenPublicCardMarker(card.wallet)
      ? { wallet: card.wallet }
      : {}),
    endpoint: publicSafeString(card.endpoint, FALLBACK_AGENT_CARD.endpoint),
    capabilities: publicSafeStringArray(
      card.capabilities,
      FALLBACK_AGENT_CARD.capabilities,
    ),
    pricing: {
      currency: publicSafeString(
        card.pricing.currency,
        FALLBACK_AGENT_CARD.pricing.currency,
      ),
      endpoints: publicSafeStringRecord(
        card.pricing.endpoints,
        FALLBACK_AGENT_CARD.pricing.endpoints,
      ),
    },
    social: {
      twitter: publicSafeString(
        card.social.twitter,
        FALLBACK_AGENT_CARD.social.twitter,
      ),
      website: publicSafeString(
        card.social.website,
        FALLBACK_AGENT_CARD.social.website,
      ),
      github: publicSafeString(
        card.social.github,
        FALLBACK_AGENT_CARD.social.github,
      ),
    },
    version: publicSafeString(card.version, FALLBACK_AGENT_CARD.version),
  };
}

// GET /api/agent-card — serve the D0xed Dev OpenClaw agent card.
// Production must not depend on `.openclaw/` being uploaded; .vercelignore
// excludes local agent workspaces, so this route falls back to a public-safe
// static contract when the local card is missing.
export async function GET() {
  let card = FALLBACK_AGENT_CARD;
  let source: "static" | "fallback" = "fallback";

  try {
    const raw = await readFile(CARD_PATH, "utf-8");
    const parsed = sanitizeAgentCard(JSON.parse(raw));
    if (parsed) {
      card = parsed;
      source = "static";
    }
  } catch {
    card = FALLBACK_AGENT_CARD;
    source = "fallback";
  }

  return NextResponse.json(withLiveMetadata(card, source), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "X-Agent-Protocol": "openclaw-v1",
      "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
    },
  });
}
