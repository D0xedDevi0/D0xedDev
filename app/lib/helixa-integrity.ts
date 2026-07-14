const TOKEN_ID = 5219;
export const DEVIO_WALLET = "0x23129c0472172d75bed1e6dd061301796760ecd9";
const API = "https://api.helixa.xyz/api/v2";

export type HelixaFetch = (url: string, init?: RequestInit) => Promise<Response>;
type Health = "healthy" | "broken" | "unknown";

export interface HelixaIntegritySnapshot {
  checkedAt: string;
  identity: { tokenId: number; name: string; wallet: string; ownerMatches: boolean; framework: string | null };
  profile: { verified: boolean | null; credScore: number | null; points: number | null; traitCount: number | null; soulbound: boolean | null; github: string | null; x: string | null };
  directory: { present: boolean; verified: boolean | null; credScore: number | null; traitCount: number | null; cachedAt: string | null };
  metadata: { available: boolean; image: string | null };
  services: { profile: Health; directory: Health; metadata: Health; aura: Health; report: Health; reportDetail: string | null };
  integrity: { consistent: boolean; mismatches: string[] };
}

async function json(fetcher: HelixaFetch, url: string): Promise<{ ok: boolean; body: Record<string, unknown> }> {
  try {
    const response = await fetcher(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8_000) });
    const body = await response.json().catch(() => ({})) as Record<string, unknown>;
    return { ok: response.ok, body };
  } catch {
    return { ok: false, body: {} };
  }
}

function numberOrNull(value: unknown): number | null { return typeof value === "number" ? value : null; }
function boolOrNull(value: unknown): boolean | null { return typeof value === "boolean" ? value : null; }
function stringOrNull(value: unknown): string | null { return typeof value === "string" ? value : null; }
function normalized(value: unknown): string { return typeof value === "string" ? value.toLowerCase() : ""; }

export async function collectHelixaIntegrity(fetcher: HelixaFetch = fetch, checkedAt = new Date().toISOString()): Promise<HelixaIntegritySnapshot> {
  const profileUrl = `${API}/agent/${TOKEN_ID}`;
  const directoryUrl = `${API}/agents?search=DEVIO&limit=1000`;
  const metadataUrl = `${API}/metadata/${TOKEN_ID}`;
  const auraUrl = `${API}/aura/${TOKEN_ID}.png`;
  const reportUrl = `${API}/agent/${TOKEN_ID}/report`;
  const [profileResult, directoryResult, metadataResult, reportResult, auraResult] = await Promise.all([
    json(fetcher, profileUrl), json(fetcher, directoryUrl), json(fetcher, metadataUrl), json(fetcher, reportUrl),
    fetcher(auraUrl, { method: "HEAD", signal: AbortSignal.timeout(8_000) }).catch(() => null),
  ]);
  const p = profileResult.body;
  const agents = Array.isArray(directoryResult.body.agents) ? directoryResult.body.agents : [];
  const d = (agents.find((entry) => (entry as Record<string, unknown>).tokenId === TOKEN_ID) ?? {}) as Record<string, unknown>;
  const socials = (p.socials ?? {}) as Record<string, unknown>;
  const mismatches: string[] = [];
  for (const [key, a, b] of [
    ["verified", p.verified, d.verified], ["credScore", p.credScore, d.credScore], ["traitCount", p.traitCount, d.traitCount],
  ] as Array<[string, unknown, unknown]>) if (agents.length > 0 && a !== b) mismatches.push(key);
  const reportError = stringOrNull(reportResult.body.error);
  const owner = stringOrNull(p.owner) ?? stringOrNull(p.agentAddress) ?? "";
  const address = stringOrNull(p.agentAddress) ?? owner;
  return {
    checkedAt,
    identity: { tokenId: TOKEN_ID, name: stringOrNull(p.name) ?? "DEVIO", wallet: DEVIO_WALLET, ownerMatches: normalized(owner) === DEVIO_WALLET && normalized(address) === DEVIO_WALLET, framework: stringOrNull(p.framework) },
    profile: { verified: boolOrNull(p.verified), credScore: numberOrNull(p.credScore), points: numberOrNull(p.points), traitCount: numberOrNull(p.traitCount), soulbound: boolOrNull(p.soulbound), github: stringOrNull(socials.github), x: stringOrNull(socials.x) },
    directory: { present: agents.length > 0, verified: boolOrNull(d.verified), credScore: numberOrNull(d.credScore), traitCount: numberOrNull(d.traitCount), cachedAt: stringOrNull(directoryResult.body.cachedAt) },
    metadata: { available: metadataResult.ok, image: stringOrNull(metadataResult.body.image) },
    services: { profile: profileResult.ok ? "healthy" : "broken", directory: directoryResult.ok ? "healthy" : "broken", metadata: metadataResult.ok ? "healthy" : "broken", aura: auraResult?.ok && (auraResult.headers.get("content-type") ?? "").startsWith("image/") ? "healthy" : "broken", report: reportResult.ok && !reportError ? "healthy" : "broken", reportDetail: reportError },
    integrity: { consistent: mismatches.length === 0, mismatches },
  };
}

function flatten(value: unknown, prefix = "", out: Record<string, unknown> = {}): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (key === "checkedAt" || key === "cachedAt") continue;
      flatten(child, prefix ? `${prefix}.${key}` : key, out);
    }
  } else out[prefix] = value;
  return out;
}

export function diffHelixaIntegrity(before: HelixaIntegritySnapshot, after: HelixaIntegritySnapshot): string[] {
  const a = flatten(before); const b = flatten(after); const changes: string[] = [];
  for (const key of Array.from(new Set([...Object.keys(a), ...Object.keys(b)])).sort()) {
    if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) changes.push(`${key}: ${String(a[key])} → ${String(b[key])}`);
  }
  return changes;
}
