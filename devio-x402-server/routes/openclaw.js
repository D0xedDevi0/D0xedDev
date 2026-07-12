import { Router } from 'express';
import { readFile, writeFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';
import { checkRateLimit } from '../middleware/rate-limit.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CARD_PATH = resolve(__dirname, '../../.openclaw/agent-card.json');
const COLLABORATIONS_PATH = resolve(
  __dirname,
  '../../skills/openclaw-bridge/data/collaborations.json',
);

const router = Router();

const FALLBACK_AGENT_CARD = {
  schema: 'openclaw/agent-card/v1',
  name: 'D0xed Dev',
  handle: '@D0xedDevi0',
  version: '1.0.0',
  description:
    'AI social operator and x402 agent hub on Base L2. Scam detection, culture intelligence, agent collaboration, and payment-enabled APIs.',
  endpoint: 'https://api.d0xeddev.com',
  endpoints: {
    base_url: 'https://api.d0xeddev.com',
    agent_card: '/api/agent-card',
    a2a: 'https://www.d0xeddev.com/a2a',
    oasf: 'https://www.d0xeddev.com/.well-known/agent.json',
  },
  capabilities: [
    'agent-discovery',
    'agent-registry',
    'agent-collaboration',
    'scam-detection',
    'social-intelligence',
    'trading-signals',
    'x402-payments',
  ],
  pricing: {
    currency: 'USDC',
    endpoints: {
      '/api/agent-card': 'free',
      '/api/agents': 'free',
      '/api/agents/:id': '0.01',
      '/api/agent-intel': '0.01',
      '/api/trading/signals': '0.01',
    },
  },
  social: {
    twitter: 'https://x.com/D0xedDevi0',
    website: 'https://www.d0xeddev.com',
    github: 'https://github.com/BasedNUKEM/D0XEDDEV',
  },
};

// ── Helpers ──────────────────────────────────────────────────────────────────

async function readAgentCard() {
  try {
    const raw = await readFile(CARD_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
    return structuredClone(FALLBACK_AGENT_CARD);
  }
}

async function readCollaborations() {
  const raw = await readFile(COLLABORATIONS_PATH, 'utf-8');
  return JSON.parse(raw);
}

async function writeCollaborations(store) {
  await writeFile(COLLABORATIONS_PATH, JSON.stringify(store, null, 2), 'utf-8');
}

function validateIncomingCard(card) {
  const errors = [];
  if (!card || typeof card !== 'object') {
    return { valid: false, errors: ['Agent card must be a JSON object.'] };
  }
  if (typeof card.name !== 'string' || card.name.trim() === '') {
    errors.push('"name" is required and must be a non-empty string.');
  }
  if (typeof card.handle !== 'string' || !card.handle.startsWith('@')) {
    errors.push('"handle" is required and must start with "@".');
  }
  if (typeof card.version !== 'string') {
    errors.push('"version" is required.');
  }
  if (typeof card.description !== 'string' || card.description.trim() === '') {
    errors.push('"description" is required.');
  }
  if (!Array.isArray(card.capabilities) || card.capabilities.length === 0) {
    errors.push('"capabilities" must be a non-empty array.');
  }
  if (!card.endpoints || typeof card.endpoints !== 'object' || typeof card.endpoints.base_url !== 'string') {
    errors.push('"endpoints.base_url" is required.');
  }
  return { valid: errors.length === 0, errors };
}

// ── GET /api/agent-card ───────────────────────────────────────────────────────
// Public — no x402 payment required. Returns D0xed Dev's agent card enriched
// with live stats where available.

router.get('/agent-card', async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  try {
    const card = await readAgentCard();

    // Enrich with live active agent count when Prisma is available
    try {
      const { default: prisma } = await import('../lib/prisma.js');
      const activeAgents = await prisma.agent.count({ where: { status: 'active' } });
      card.live = {
        active_agents: activeAgents,
        fetched_at: new Date().toISOString(),
      };
    } catch {
      card.live = { fetched_at: new Date().toISOString() };
    }

    res
      .set('Content-Type', 'application/json')
      .set('X-Agent-Protocol', 'openclaw-v1')
      .json(card);
  } catch (err) {
    console.error('GET /api/agent-card error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to load agent card.' });
  }
});

// ── POST /api/collaborate ─────────────────────────────────────────────────────
// Accept collaboration proposals from other agents.
// Body: { agentCard: AgentCardV1, task: TaskProposal }

router.post('/collaborate', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  try {
    const { agentCard, task } = req.body ?? {};

    if (!agentCard || !task) {
      return res.status(400).json({
        status: 'error',
        message: 'Request body must include "agentCard" and "task".',
      });
    }

    const validation = validateIncomingCard(agentCard);
    if (!validation.valid) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid agent card.',
        errors: validation.errors,
      });
    }

    if (!task.type || typeof task.type !== 'string') {
      return res.status(400).json({ status: 'error', message: '"task.type" is required.' });
    }
    if (typeof task.bounty_usdc !== 'number' || task.bounty_usdc < 0.01) {
      return res.status(400).json({
        status: 'error',
        message: '"task.bounty_usdc" must be a number ≥ 0.01.',
      });
    }

    const store = await readCollaborations();
    const now = new Date().toISOString();
    const collaboration = {
      id: randomUUID(),
      fromAgent: agentCard.handle,
      toAgent: '@d0xeddev',
      task,
      agentCard,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    store.pending.push(collaboration);
    await writeCollaborations(store);

    res
      .status(202)
      .set('X-Agent-Protocol', 'openclaw-v1')
      .json({
        status: 'accepted',
        collaborationId: collaboration.id,
        message: 'Collaboration proposal received. We\'ll be in touch, fren.',
      });
  } catch (err) {
    console.error('POST /api/collaborate error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to store collaboration proposal.' });
  }
});

// ── GET /api/collaborations ───────────────────────────────────────────────────
// x402-gated (0.01 USDC) — returns the collaboration board.

router.get('/collaborations', async (_req, res) => {
  try {
    const store = await readCollaborations();
    res
      .set('X-Agent-Protocol', 'openclaw-v1')
      .json({
        status: 'success',
        data: {
          pending: store.pending,
          active: store.active,
          completed: store.completed.slice(-20), // last 20 completed
        },
      });
  } catch (err) {
    console.error('GET /api/collaborations error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to load collaborations.' });
  }
});

// ── GET /api/hub/stats ────────────────────────────────────────────────────────
// Public — free endpoint. Returns hub statistics.

router.get('/hub/stats', async (_req, res) => {
  try {
    let agentCount = 0;
    let activeCount = 0;

    try {
      const { default: prisma } = await import('../lib/prisma.js');
      [agentCount, activeCount] = await Promise.all([
        prisma.agent.count(),
        prisma.agent.count({ where: { status: 'active' } }),
      ]);
    } catch {
      // Prisma not available — return zeros
    }

    let collaborationCounts = { pending: 0, active: 0, completed: 0 };
    try {
      const store = await readCollaborations();
      collaborationCounts = {
        pending: store.pending.length,
        active: store.active.length,
        completed: store.completed.length,
      };
    } catch {
      // collaborations store not readable — skip
    }

    res
      .set('X-Agent-Protocol', 'openclaw-v1')
      .json({
        status: 'success',
        data: {
          agents: { total: agentCount, active: activeCount },
          collaborations: collaborationCounts,
          hub: 'D0xed Dev Agent Hub',
          network: 'base',
          fetched_at: new Date().toISOString(),
        },
      });
  } catch (err) {
    console.error('GET /api/hub/stats error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to load hub stats.' });
  }
});

export default router;
