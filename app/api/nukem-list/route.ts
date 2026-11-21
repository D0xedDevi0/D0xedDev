import { getX402ApiBase } from '../lib/x402-upstream';

export async function GET() {
  const unavailable = () => Response.json(
    { status: 'error', message: 'The verified list is temporarily unavailable.' },
    { status: 503, headers: { 'Cache-Control': 'no-store' } },
  );
  try {
    const res = await fetch(`${getX402ApiBase()}/api/nukem-list`, {
      headers: { Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(4000),
      next: { revalidate: 60 },
    });
    if (!res.ok) return unavailable();
    const body = await res.json();
    if (body?.status !== 'success' || !Array.isArray(body.data?.entries) ||
        body.data.count !== body.data.entries.length) return unavailable();
    const { version, updatedAt, count, entries } = body.data;
    const publicEntries = [];
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object') return unavailable();
      const { id, type, value, displayName, reason, evidence, addedAt } = entry;
      if (!['x-handle', 'wallet', 'token'].includes(type) ||
          ![id, value, displayName, reason, evidence, addedAt].every(v => typeof v === 'string') ||
          !Number.isFinite(Date.parse(addedAt))) return unavailable();
      publicEntries.push({ id, type, value, displayName, reason, evidence, addedAt });
    }
    return Response.json({ status: 'success', data: { version, updatedAt, count, entries: publicEntries } });
  } catch {
    return unavailable();
  }
}
