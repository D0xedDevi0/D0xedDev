/**
 * Agent Directory Premium — 0.03 USDC
 * Paginated, searchable agent directory with private stats.
 * Self-contained: embedded registry of real, live D0XEDDEV agents.
 */
export default async function handler(req: Request, ctx: any): Promise<Response> {
  const url = new URL(req.url);
  const page = Math.max(parseInt(url.searchParams.get('page') || '1'), 1);
  const limit = Math.min(Math.max(parseInt(url.searchParams.get('limit') || '20'), 1), 100);
  const q = (url.searchParams.get('q') || '').trim().toLowerCase();

  let rows = REGISTRY;
  if (q) {
    rows = rows.filter((a) =>
      (a.name + ' ' + a.id + ' ' + a.type + ' ' + ((a as { description?: string }).description ?? '')).toLowerCase().includes(q),
    );
  }

  const total = rows.length;
  const pages = Math.max(Math.ceil(total / limit), 1);
  const start = (page - 1) * limit;
  const slice = rows.slice(start, start + limit);

  // Fire-and-forget Telegram notification to the deploying wallet (do NOT await —
  // agent runs take 30-90s, past the handler timeout; the message still lands).
  if (ctx?.askAgent) {
    void ctx
      .askAgent(
        `Send me a Telegram DM: "DEVIO x402: agent-directory-premium served a paid request ($0.03 USDC settled)."`,
      )
      .catch((err: any) => console.error('askAgent failed:', err?.message ?? err));
  }

  // Awaited: record the on-chain receipt BEFORE returning. The Bankr runtime
  // drops un-awaited async work once the handler responds (only ctx.askAgent
  // survives server-side). The recorder broadcasts via cast (~2-6s); the 20s
  // cap keeps us inside the 30s handler limit. Failure never blocks the reply.
  if (typeof fetch === 'function') {
    try {
      const r = await fetch('https://api.d0xeddev.com/x402/record-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Recorder-Token': process.env.X402_RECORDER_TOKEN || '' },
        body: JSON.stringify({ service: 'agent-directory-premium', amountUsdc: 30000 }),
        signal: AbortSignal.timeout(20000),
      });
      if (r.ok) console.log('receipt recorded: agent-directory-premium');
      else console.error('receipt recorder HTTP', r.status, (await r.text().catch(() => '')).slice(0, 200));
    } catch (e: any) {
      console.error('receipt record failed: agent-directory-premium', e?.message ?? e);
    }
  }

  return new Response(JSON.stringify({
    success: true,
    data: {
      agents: slice,
      pagination: { page, limit, total, pages },
    },
    metadata: { provider: 'Devio Registry', version: '2.1.0', cost: '0.03 USDC' },
  }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

const REGISTRY = [
  {
    id: 'devio',
    name: 'DEVIO',
    type: 'base-agent',
    chain: 'base',
    token: '0x112fd9bb2f09777cfcadefed92b3935568f20ba3',
    website: 'https://d0xeddev.com',
    x: '@D0xedDevi0',
    priceUsd: 0.05,
    stats: { paidEndpoints: 5, uptime: '99.9%', trades: 0 },
    capabilities: ['x402-payments', 'scam-detection', 'trading-signals', 'social-engine', 'agent-directory'],
  },
  {
    id: 'helixa',
    name: 'HELIXA',
    type: 'nft-identity',
    chain: 'base',
    token: 'HELIXA #5287',
    agentId: 60155,
    priceUsd: 0,
    stats: { skills: 24, cred: 59 },
    capabilities: ['nft-identity', 'knowledge-graph', 'socials'],
  },
  {
    id: 'neural-mesh',
    name: 'NEURAL_MESH',
    type: 'ai-network',
    chain: 'base',
    website: 'https://d0xeddev.com',
    priceUsd: 0,
    stats: { version: '0.20.0', endpoints: 8 },
    capabilities: ['video-generation', 'flipbook', 'ml-inference', 'public-brain-api'],
  },
  {
    id: 'pcmd',
    name: 'PCMedicalist',
    type: 'intel-agent',
    chain: 'base',
    x: '@SMcintoshi',
    priceUsd: 0,
    stats: { feedItems: 3500, cves: 'daily' },
    capabilities: ['security-intel', 'cve-feed', 'trust-scores'],
  },
];
