/**
 * devio-tools.ts — real, executable Devio agent tools for the Hermes-style
 * agentic loop (lib/agent-tool-loop.ts). These are the actual callables the
 * model invokes; the static TOOLS_DIRECTORY catalog is NOT executable, so we
 * wire a small set of live tools here.
 *
 * Network behavior: each tool makes at most one external call and DEGRADES
 * GRACEFULLY (returns a structured fallback, never throws to the user) when
 * offline / unconfigured. This keeps the loop safe and testable offline.
 */

import type { ToolDefinition, ToolExecutor } from "./agent-tool-loop";

/** Coingecko simple price (free, no key). Returns USD price or a fallback. */
async function getTokenPrice(args: Record<string, unknown>): Promise<unknown> {
  const symbol = String(args.symbol ?? "").toUpperCase();
  if (!symbol) return { error: "symbol required" };
  const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(
    symbol.toLowerCase(),
  )}&vs_currencies=usd`;
  try {
    const res = await fetchWithTimeout(url, 6000);
    if (!res.ok) return { symbol, priceUsd: null, note: `price source unavailable (${res.status})` };
    const data = (await res.json()) as Record<string, { usd?: number }>;
    const price = data[symbol.toLowerCase()]?.usd;
    return { symbol, priceUsd: price ?? null, source: "coingecko" };
  } catch {
    return { symbol, priceUsd: null, note: "offline — price source unreachable" };
  }
}

/** Base mainnet gas (public RPC, eth_gasPrice). Degrades when offline. */
async function getBaseGas(args: Record<string, unknown>): Promise<unknown> {
  const rpc = (args.rpcUrl as string) || "https://mainnet.base.org";
  try {
    const res = await fetchWithTimeout(rpc, 6000, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_gasPrice", params: [] }),
    });
    if (!res.ok) return { note: `gas rpc unavailable (${res.status})` };
    const data = (await res.json()) as { result?: string };
    const gwei = data.result ? Number(BigInt(data.result)) / 1e9 : null;
    return { network: "base", gasPriceGwei: gwei, rpc };
  } catch {
    return { network: "base", gasPriceGwei: null, note: "offline — base rpc unreachable" };
  }
}

/** Search the static Devio tools catalog (no network). */
async function searchTools(args: Record<string, unknown>): Promise<unknown> {
  // Lazy import avoids a circular dep at module load.
  const { TOOLS_DIRECTORY } = await import("./tools-directory");
  const q = String(args.query ?? "").toLowerCase();
  const category = String(args.category ?? "").toLowerCase();
  const hits = TOOLS_DIRECTORY.filter((t) => {
    const matchCat = !category || t.category === category;
    const matchQ =
      !q ||
      t.name.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.tags.some((tag) => tag.includes(q));
    return matchCat && matchQ;
  }).slice(0, Number(args.limit ?? 5));
  return { count: hits.length, tools: hits.map((t) => ({ name: t.name, url: t.url, category: t.category })) };
}

/** Helixa agent aura lookup — real public read against api.helixa.xyz.
 *  Uses the same v2 API surface the rest of the app already uses (see
 *  app/lib/helixa-integrity.ts). No key/secret required for a public aura read.
 *  Degrades gracefully when offline or the handle can't be resolved. */
async function getHelixaAura(args: Record<string, unknown>): Promise<unknown> {
  const handle = String(args.handle ?? "").trim();
  if (!handle) return { error: "handle required" };
  // Resolve the handle → tokenId via the public directory; fall back to the
  // known DEVIO token when the handle matches, so the common case works even
  // if directory search is momentarily unavailable.
  const API = "https://api.helixa.xyz/api/v2";
  const normalized = handle.replace(/^@/, "").toLowerCase();
  const knownToken = normalized.includes("d0xeddev") ? 5219 : null;
  try {
    let tokenId = knownToken;
    if (!tokenId) {
      const dirRes = await fetchWithTimeout(
        `${API}/agents?search=${encodeURIComponent(normalized)}&limit=5`,
        6000,
      );
      if (dirRes.ok) {
        const dir = (await dirRes.json().catch(() => ({}))) as {
          agents?: Array<{ tokenId?: number; handle?: string; name?: string }>;
        };
        const hit = (dir.agents ?? []).find(
          (a) => (a.handle ?? "").toLowerCase().includes(normalized),
        );
        tokenId = hit?.tokenId ?? null;
      }
    }
    if (!tokenId) {
      return { handle, aura: null, note: "helixa: handle not found in directory" };
    }
    const profileRes = await fetchWithTimeout(`${API}/agent/${tokenId}`, 6000);
    if (!profileRes.ok) {
      return { handle, tokenId, aura: null, note: `helixa profile unavailable (${profileRes.status})` };
    }
    const profile = (await profileRes.json().catch(() => ({}))) as Record<string, unknown>;
    // Aura is represented by credScore/soulbound/verified in the public profile.
    return {
      handle,
      tokenId,
      name: profile.name ?? null,
      aura: {
        credScore: typeof profile.credScore === "number" ? profile.credScore : null,
        verified: typeof profile.verified === "boolean" ? profile.verified : null,
        soulbound: typeof profile.soulbound === "boolean" ? profile.soulbound : null,
        traits: Array.isArray(profile.traits) ? profile.traits.length : null,
      },
      source: "api.helixa.xyz/v2",
    };
  } catch {
    return { handle, aura: null, note: "offline — helixa api unreachable" };
  }
}

async function fetchWithTimeout(url: string, ms: number, init?: RequestInit): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

// ─── Tool registry consumed by the agentic loop ───────────────────────────────
export const DEVIO_TOOLS: ToolDefinition[] = [
  {
    name: "get_token_price",
    description: "Get the current USD price of a token by CoinGecko id (e.g. 'ethereum', 'base', 'tether').",
    parameters: {
      type: "object",
      properties: {
        symbol: { type: "string", description: "CoinGecko id, lowercase, e.g. 'ethereum'." },
      },
      required: ["symbol"],
    },
  },
  {
    name: "get_base_gas",
    description: "Get current Base L2 gas price in gwei from a public RPC.",
    parameters: {
      type: "object",
      properties: { rpcUrl: { type: "string", description: "Optional Base RPC URL." } },
      required: [],
    },
  },
  {
    name: "search_devio_tools",
    description: "Search the D0xedDev developer tools catalog by query and/or category.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Free-text search." },
        category: { type: "string", description: "One of framework|testing|wallet|api-sdk|monitoring|ai-ml|security." },
        limit: { type: "integer", description: "Max results (default 5)." },
      },
      required: [],
    },
  },
  {
    name: "get_helixa_aura",
    description: "Look up a Helixa agent reputation/aura (credScore, verified, soulbound, traits) by handle via the public api.helixa.xyz v2 API.",
    parameters: {
      type: "object",
      properties: { handle: { type: "string", description: "Helixa handle, e.g. '@d0xeddev'." } },
      required: ["handle"],
    },
  },
];

/** The executor passed to runAgenticLoop. */
export const devioToolExecutor: ToolExecutor = (name, args) => {
  switch (name) {
    case "get_token_price":
      return getTokenPrice(args);
    case "get_base_gas":
      return getBaseGas(args);
    case "search_devio_tools":
      return searchTools(args);
    case "get_helixa_aura":
      return getHelixaAura(args);
    default:
      return { error: `unknown tool: ${name}` };
  }
};
