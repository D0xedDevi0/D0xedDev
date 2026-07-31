/**
 * app/lib/neural-mesh-client.ts
 * Server-side client for the NEURAL_MESH memory service running on the VPS host.
 * Only callable from Next.js API routes (server-side) — never exposed to browser.
 */

const MESH_URL = process.env.NEURAL_MESH_URL || "http://172.20.0.1:4021";
const MESH_TOKEN = process.env.NEURAL_MESH_API_TOKEN || "";

interface MeshNode {
  id: string;
  content: string;
  type: string;
  trust: number;
  provenance?: string;
  by?: string;
  created_at?: number;
  meta?: Record<string, unknown>;
}

interface RecallResult {
  results: MeshNode[];
}

interface DreamReport {
  ok: boolean;
  insights: string[];
  archived: number;
  reinforced: number;
  error?: string;
}

interface MeshStats {
  total_nodes: number;
  active_nodes: number;
  consolidated: number;
  version: string;
  provenance_breakdown: { source: string; count: number }[];
}

interface AddResult {
  id: string;
  content: string;
  type: string;
}

async function meshFetch<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const { method = "GET", body, auth = false } = options;

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (auth && MESH_TOKEN) {
    headers["Authorization"] = `Bearer ${MESH_TOKEN}`;
  }

  const res = await fetch(`${MESH_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "unknown error");
    throw new Error(`Mesh ${method} ${path} failed (${res.status}): ${text.slice(0, 200)}`);
  }

  return res.json() as Promise<T>;
}

// ─── Public (no auth) ──────────────────────────────────────────

export async function meshHealth(): Promise<{ status: string; nodes: number; version: string }> {
  return meshFetch("/health");
}

export async function meshPublic(q?: string, limit = 10): Promise<{ total: number; results: MeshNode[] }> {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  params.set("limit", String(Math.min(limit, 50)));
  return meshFetch(`/mesh/public?${params.toString()}`);
}

export async function meshStats(): Promise<MeshStats> {
  return meshFetch("/mesh/stats");
}

export async function meshRecall(query: string, limit = 5, mode = "hybrid"): Promise<RecallResult> {
  return meshFetch("/mesh/recall", {
    method: "POST",
    body: { query, limit, mode },
  });
}

// ─── Auth-required ─────────────────────────────────────────────

export async function meshAdd(
  content: string,
  opts?: { type?: string; provenance?: string; by?: string; meta?: Record<string, unknown> },
): Promise<AddResult> {
  return meshFetch("/mesh/add", {
    method: "POST",
    body: { content, ...opts },
    auth: true,
  });
}

export async function meshDream(muse: "template" | "llm" | false = "template"): Promise<DreamReport> {
  return meshFetch("/mesh/dream", {
    method: "POST",
    body: { muse: muse === false ? undefined : muse },
    auth: true,
  });
}

export async function meshExport(path?: string): Promise<{ path: string; ok: boolean }> {
  return meshFetch("/mesh/export", {
    method: "POST",
    body: path ? { path } : {},
    auth: true,
  });
}

// ─── Convenience ───────────────────────────────────────────────

/**
 * Add a memory to the mesh. Thin wrapper around meshAdd with defaults.
 */
export async function remember(
  content: string,
  provenance: string,
  by = "d0xeddev-app",
): Promise<AddResult> {
  return meshAdd(content, { provenance, by });
}

/**
 * Query the mesh and return the top result text, or null.
 */
export async function recallTop(query: string): Promise<string | null> {
  try {
    const { results } = await meshRecall(query, 1, "hybrid");
    return results[0]?.content ?? null;
  } catch {
    return null;
  }
}
