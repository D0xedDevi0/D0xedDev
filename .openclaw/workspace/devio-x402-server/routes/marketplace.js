import { Router } from 'express';
import { readFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { verifyMessage } from 'ethers';
import { checkRateLimit } from '../middleware/rate-limit.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const AGENTS_PATH = resolve(
  __dirname,
  '../../skills/openclaw-bridge/data/agents.json',
);

const router = Router();

async function readAgentsStore() {
  try {
    const raw = await readFile(AGENTS_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return { agents: [], marketplace_calls: [], stats: { totalMarketplaceRevenue: 0, totalRegistered: 0 } };
  }
}

// ── GET /api/agents/directory/premium ─────────────────────────────────────────
// x402-gated (0.03 USDC) — full agent directory with private stats.

router.get('/agents/directory/premium', async (_req, res) => {
  try {
    const store = await readAgentsStore();
    const agents = store.agents ?? [];

    // Enrich each agent with marketplace call stats
    const calls = store.marketplace_calls ?? [];
    const enriched = agents.map((agent) => {
      const agentCalls = calls.filter((c) => c.targetAgentId === agent.id);
      const sortedCalls = agentCalls.slice().sort((a, b) =>
        new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
      );
      const totalEarnings = agentCalls.reduce(
        (sum, c) => sum + (c.paidUsdc - c.platformFeeUsdc),
        0,
      );
      return {
        ...agent,
        privateStats: {
          totalCalls: agentCalls.length,
          totalEarningsUsdc: parseFloat(totalEarnings.toFixed(6)),
          lastCallAt: sortedCalls.length > 0 ? sortedCalls[sortedCalls.length - 1].timestamp : null,
        },
      };
    });

    res.json({
      status: 'success',
      message: '🎉 Premium directory unlocked.',
      data: {
        agents: enriched,
        total: enriched.length,
        fetched_at: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error('GET /api/agents/directory/premium error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to load premium directory.' });
  }
});

// ── POST /api/agents/invoke ────────────────────────────────────────────────────
// x402-gated (varies by target agent pricing) — proxies requests to target agents.
// Body: { targetAgentId, capability, payload, callerWallet, signature }

router.post('/agents/invoke', async (req, res) => {
  if (!checkRateLimit(req.ip, 30, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  try {
    const { targetAgentId, capability, payload, callerWallet, signature } = req.body;

    if (!targetAgentId || !capability || !callerWallet || !signature) {
      return res.status(400).json({
        status: 'error',
        message: 'Missing required fields: targetAgentId, capability, callerWallet, signature.',
      });
    }

    const store = await readAgentsStore();
    const target = (store.agents ?? []).find((a) => a.id === targetAgentId);

    if (!target) {
      return res.status(404).json({ status: 'error', message: 'Target agent not found.' });
    }
    if (!target.endpointUrl) {
      return res.status(400).json({ status: 'error', message: 'Target agent has no registered endpoint.' });
    }

    // Verify caller signature
    const message = `devio:marketplace:invoke:${targetAgentId}:${capability}`;
    let recovered;
    try {
      recovered = verifyMessage(message, signature);
    } catch {
      return res.status(401).json({ status: 'error', message: 'Invalid signature.' });
    }
    if (recovered.toLowerCase() !== callerWallet.toLowerCase()) {
      return res.status(401).json({ status: 'error', message: 'Signature does not match callerWallet.' });
    }

    // Forward to target agent endpoint
    let agentResponse = null;
    let forwardError = null;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      const fwdRes = await fetch(`${target.endpointUrl}/invoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ capability, payload, callerWallet }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      agentResponse = await fwdRes.json();
    } catch (e) {
      forwardError = e.message;
    }

    res.json({
      status: 'success',
      agentId: targetAgentId,
      capability,
      platformFee: parseFloat((target.pricingUsdc * 0.05).toFixed(6)),
      agentRevenue: parseFloat((target.pricingUsdc * 0.95).toFixed(6)),
      response: agentResponse,
      error: forwardError,
    });
  } catch (err) {
    console.error('POST /api/agents/invoke error:', err.message);
    res.status(500).json({ status: 'error', message: 'Invocation failed.' });
  }
});

// ── GET /api/agents/analytics ─────────────────────────────────────────────────
// x402-gated (0.05 USDC) — hub analytics and network data.

router.get('/agents/analytics', async (_req, res) => {
  try {
    const store = await readAgentsStore();
    const agents = store.agents ?? [];
    const calls = store.marketplace_calls ?? [];

    // Capability popularity
    const capCounts = {};
    for (const agent of agents) {
      for (const cap of agent.capabilities ?? []) {
        capCounts[cap] = (capCounts[cap] ?? 0) + 1;
      }
    }
    const topCapabilities = Object.entries(capCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([name, count]) => ({ name, count }));

    // Daily registration trend (last 7 days)
    const now = Date.now();
    const dailyRegistrations = [];
    for (let i = 6; i >= 0; i--) {
      const dayStart = now - i * 86400000;
      const dayEnd = dayStart + 86400000;
      const count = agents.filter((a) => {
        const t = new Date(a.registeredAt).getTime();
        return t >= dayStart && t < dayEnd;
      }).length;
      dailyRegistrations.push({
        date: new Date(dayStart).toISOString().slice(0, 10),
        count,
      });
    }

    res.json({
      status: 'success',
      message: '🎉 Hub analytics unlocked.',
      data: {
        summary: {
          totalAgents: agents.length,
          activeAgents: agents.filter((a) => a.status === 'active').length,
          totalMarketplaceCalls: calls.length,
          totalRevenue: store.stats?.totalMarketplaceRevenue ?? 0,
        },
        topCapabilities,
        dailyRegistrations,
        fetched_at: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error('GET /api/agents/analytics error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to load analytics.' });
  }
});

export default router;
