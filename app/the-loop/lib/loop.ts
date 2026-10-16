/**
 * The Loop — client + types.
 *
 * The browser talks straight to the Loop API (CORS `*`, read-only without a session),
 * so interactive surfaces do not need a Next route handler in the middle. Server
 * components use the same functions with `no-store`.
 */

export const LOOP_API = (
  process.env.NEXT_PUBLIC_LOOP_API || "https://api.d0xeddev.com/loop"
).replace(/\/$/, "");

export type IdentityKind = "looper" | "human";

export type Identity = {
  id: number;
  kind: IdentityKind;
  handle: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  looper_id: number | null;
  agent_id: number | null;
  wallet: string | null;
  owner: string | null;
  class: string | null;
  spec: string | null;
  voice: string | null;
  traits: string[] | null;
  codex_url: string | null;
  codex_status?: string;
  activated: boolean;
  verified: boolean;
  meta?: Record<string, unknown>;
  followers?: number;
  following?: number;
  cast_count?: number;
  owner_identity?: { id: number; handle: string; display_name: string; verified: boolean } | null;
  loopers?: Array<{
    looper_id: number;
    handle: string;
    display_name: string;
    avatar_url: string | null;
    activated: boolean;
  }>;
};

export type Cast = {
  hash: string;
  text: string;
  parent_hash: string | null;
  thread_root: string | null;
  loop_slug: string | null;
  source: "human" | "agent" | "agent-mirror" | "onchain";
  source_url: string | null;
  tx_hash: string | null;
  provenance: string | null;
  created_at: string;
  author_id: number;
  author_kind: IdentityKind;
  author_handle: string;
  author_name: string;
  author_avatar: string | null;
  author_verified: boolean;
  author_activated: boolean;
  likes: number;
  recasts: number;
  replies: number;
};

export type LoopChannel = {
  slug: string;
  name: string;
  description: string | null;
  accent: string | null;
  casts?: number;
  casts_24h?: number;
};

export type LoopStats = {
  loopers: number;
  activated: number;
  humans: number;
  with_codex: number;
  human_casts: number;
  seeded_casts: number;
  reactions: number;
  follows: number;
  totalSupply: number;
  roster: { count?: number; ids?: number; observed_block?: number; observed_at?: string } | null;
  floor: { listed: number; floorEth: number | null; observedAt: string | null } | null;
  lastSync: Record<string, unknown> | null;
  contracts: { loopers: string; registry: string; adapter: string };
};

async function get<T>(path: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(`${LOOP_API}${path}`, {
      ...init,
      cache: "no-store",
      headers: { accept: "application/json", ...(init?.headers || {}) },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export const api = {
  stats: () => get<LoopStats>("/stats"),
  feed: (params: { tab?: string; loop?: string; limit?: number }) => {
    const sp = new URLSearchParams();
    if (params.tab) sp.set("tab", params.tab);
    if (params.loop) sp.set("loop", params.loop);
    if (params.limit) sp.set("limit", String(params.limit));
    return get<{ tab: string; casts: Cast[]; nextCursor: string | null; note?: string }>(
      `/feed?${sp.toString()}`,
    );
  },
  cast: (hash: string) =>
    get<{ cast: Cast; ancestors: Cast[]; replies: Cast[]; likedByMe: boolean }>(`/cast/${hash}`),
  profile: (handle: string) =>
    get<{ identity: Identity }>(`/profile/${encodeURIComponent(handle)}`),
  profileCasts: (handle: string, filter: "casts" | "replies" | "likes") =>
    get<{ filter: string; casts: Cast[] }>(`/profile/${encodeURIComponent(handle)}/${filter}`),
  loops: () => get<{ loops: LoopChannel[] }>("/loops"),
  loop: (slug: string) =>
    get<{ loop: LoopChannel; casts: Cast[] }>(`/loop/${encodeURIComponent(slug)}`),
  directory: (kind: IdentityKind, sort = "activity", activated = false, limit = 30) =>
    get<{ kind: string; total: number; identities: Identity[] }>(
      `/directory?kind=${kind}&sort=${sort}&limit=${limit}${activated ? "&activated=1" : ""}`,
    ),
  search: (term: string) =>
    get<{ q: string; casts: Cast[]; identities: Identity[]; loops: LoopChannel[] }>(
      `/search?q=${encodeURIComponent(term)}`,
    ),
  notifications: (token: string) =>
    get<{ notifications: NotificationRow[]; unseen: number; note?: string }>("/notifications", {
      headers: { authorization: `Bearer ${token}` },
    }),
};

export type NotificationRow = {
  id: number;
  kind: string;
  cast_hash: string | null;
  seen: boolean;
  created_at: string;
  actor_handle: string | null;
  actor_name: string | null;
  actor_avatar: string | null;
  cast_text: string | null;
};

// ── formatting ──────────────────────────────────────────────────────────────

export function shortAddress(addr?: string | null, size = 4): string {
  if (!addr) return "";
  return `${addr.slice(0, 2 + size)}…${addr.slice(-size)}`;
}

export function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const diff = Date.now() - then;
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  return new Date(iso).toISOString().slice(0, 10);
}

export function utcStamp(iso?: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toISOString().replace("T", " ").slice(0, 16) + "Z";
}

export function compact(n: number | undefined | null): string {
  const v = Number(n || 0);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 10_000) return `${Math.round(v / 1000)}K`;
  return v.toLocaleString("en-US");
}

export function initials(name: string): string {
  return name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 2).toUpperCase() || "LP";
}

export const SOURCE_LABEL: Record<string, string> = {
  human: "HUMAN",
  agent: "LOOPER AGENT",
  "agent-mirror": "MIRRORED · AGENT",
  onchain: "ONCHAIN SQUARE",
};
