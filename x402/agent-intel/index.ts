/**
 * Agent Intelligence — 0.05 USDC
 * Returns agent metadata from the D0XEDDEV agent registry.
 * Self-contained: embedded registry of real, live agents (no backend dependency).
 */
export default async function handler(req: Request, ctx: any): Promise<Response> {
  const url = new URL(req.url);
  const agentId = (url.searchParams.get('agentId') || '').trim().toLowerCase();

  if (!agentId) {
    return new Response(JSON.stringify({ error: 'agentId is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const agent = REGISTRY.find((a) => a.id === agentId);
  if (!agent) {
    return new Response(JSON.stringify({
      success: false,
      error: `Agent not found: ${agentId}`,
      metadata: { provider: 'Devio Registry', version: '2.1.0', cost: '0.05 USDC' },
    }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Fire-and-forget Telegram notification to the deploying wallet (do NOT await —
  // agent runs take 30-90s, past the handler timeout; the message still lands).
  if (ctx?.askAgent) {
    void ctx
      .askAgent(
        `Send me a Telegram DM: "DEVIO x402: agent-intel served a paid request ($0.05 USDC settled)."`,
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
        body: JSON.stringify({ service: 'agent-intel', amountUsdc: 50000 }),
        signal: AbortSignal.timeout(20000),
      });
      if (r.ok) console.log('receipt recorded: agent-intel');
      else console.error('receipt recorder HTTP', r.status, (await r.text().catch(() => '')).slice(0, 200));
    } catch (e: any) {
      console.error('receipt record failed: agent-intel', e?.message ?? e);
    }
  }

  return new Response(JSON.stringify({
    success: true,
    data: agent,
    metadata: { provider: 'Devio Registry', version: '2.1.0', cost: '0.05 USDC' },
  }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

// Real agents from the D0XEDDEV ecosystem — verified, live identities.
const REGISTRY = [
  {
    id: 'devio',
    name: 'DEVIO',
    type: 'base-agent',
    chain: 'base',
    token: '0x112fd9bb2f09777cfcadefed92b3935568f20ba3',
    website: 'https://d0xeddev.com',
    x: '@D0xedDevi0',
    capabilities: ['x402-payments', 'scam-detection', 'trading-signals', 'social-engine', 'agent-directory'],
    description: 'DEVIO — Base L2 agent hub orchestrating paid x402 APIs, scam intelligence, and autonomous social engine.',
    status: 'active',
  },
  {
    id: 'helixa',
    name: 'HELIXA',
    type: 'nft-identity',
    chain: 'base',
    token: 'HELIXA #5287',
    agentId: 60155,
    capabilities: ['nft-identity', 'knowledge-graph', 'socials'],
    description: 'HELIXA — on-chain NFT identity agent with a live knowledge graph and social presence on Base.',
    status: 'active',
  },
  {
    id: 'neural-mesh',
    name: 'NEURAL_MESH',
    type: 'ai-network',
    chain: 'base',
    website: 'https://d0xeddev.com',
    capabilities: ['video-generation', 'flipbook', 'ml-inference', 'public-brain-api'],
    description: 'NEURAL_MESH — AI network with a public brain API, video generation, and ML inference endpoints.',
    status: 'active',
  },
  {
    id: 'pcmd',
    name: 'PCMedicalist',
    type: 'intel-agent',
    chain: 'base',
    x: '@SMcintoshi',
    capabilities: ['security-intel', 'cve-feed', 'trust-scores'],
    description: 'PCMedicalist — security intelligence agent publishing a RAG-grade intel feed (3.5K items, CVEs, trust scores).',
    status: 'active',
  },
];
