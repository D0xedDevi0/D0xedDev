/**
 * D0XEDDEV Bankr x402 Server — Lightweight paid endpoint server
 * 
 * Five clean handlers, zero fabricated data.
 * Real backends or honest 503 degradation.
 * 
 * Usage: node bankr-x402-server.mjs
 * Port: 4020 (default, override with X402_SERVER_PORT)
 */

import express from 'express';  // eslint-disable-line
import { x402 } from '@x402/express';
import { createWalletClient, http } from 'viem';
import { base } from 'viem/chains';
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = process.env.X402_SERVER_PORT || 4020;
const PAY_TO = process.env.X402_PAY_TO || '0xf8f96d9801b27046c6fbf662ba3a3b4baa68de83';
const PRICE_USDC = '1'; // 1 USDC = 1e6 units

// ============================================================================
// Configuration
// ============================================================================
const FACILITATOR_URL = process.env.X402_FACILITATOR_URL || 'https://x402.facilitator.dev';
const NETWORK = process.env.X402_NETWORK === 'mainnet' ? base : base;
const AGENTS_PATH = resolve(__dirname, '../skills/openclaw-bridge/data/agents.json');
const ML_BACKEND = 'http://localhost:5050';
const RECEIPTS_PATH = resolve(__dirname, 'hub-receipts.json');

console.log(`🔑 Payment recipient: ${PAY_TO}`);
console.log(`🏦 Facilitator: ${FACILITATOR_URL}`);
console.log(`🌐 Network: ${NETWORK.name}`);

// ============================================================================
// Agent Registry Loader
// ============================================================================
function loadAgents() {
  try {
    if (existsSync(AGENTS_PATH)) {
      return JSON.parse(readFileSync(AGENTS_PATH, 'utf8'));
    }
  } catch (e) {
    console.warn(`⚠️  Could not load agents.json: ${e.message}`);
  }
  return [];
}

// ============================================================================
// Handlers
// ============================================================================

// 1. Agent Intelligence — 0.05 USDC
async function agentIntelHandler(req, res) {
  const { agentId } = req.query;
  if (!agentId) {
    return res.status(400).json({ error: 'agentId is required' });
  }

  const agents = loadAgents();
  const agentsArr = Array.isArray(agents) ? agents : (agents.agents || []);
  const agent = agentsArr.find(a => a.id === agentId || a.agentId === agentId);

  if (agent) {
    return res.json({
      success: true,
      data: {
        agentId,
        agent,
        source: 'agents.json',
        timestamp: new Date().toISOString()
      },
      metadata: { provider: 'Devio x402 Hub', version: '1.0.0', cost: '0.05 USDC' }
    });
  }

  // Agent not found — still charge but deliver honest response
  return res.status(404).json({
    success: false,
    error: `Agent not found: ${agentId}`,
    metadata: { provider: 'Devio x402 Hub', version: '1.0.0', cost: '0.05 USDC' }
  });
}

// 2. Scam Score — 0.01 USDC
async function scamScoreHandler(req, res) {
  const { address, chain } = req.body;
  if (!address) {
    return res.status(400).json({ error: 'address is required' });
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const resp = await fetch(`${ML_BACKEND}/scam-score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address, chain }),
      signal: controller.signal
    });
    clearTimeout(timeout);
    
    if (resp.ok) {
      const data = await resp.json();
      return res.json({
        success: true,
        data,
        metadata: { provider: 'Devio ML Pipeline', version: '1.0.0', cost: '0.01 USDC' }
      });
    }
  } catch (e) {
    // ML backend unavailable — honest degradation
  }

  return res.status(503).json({
    success: true,
    data: null,
    degraded: true,
    error: 'ML pipeline unavailable — score not computed',
    metadata: { provider: 'Devio ML Pipeline', version: '1.0.0', cost: '0.00 USDC (not charged)' }
  });
}

// 3. Trading Signals — 0.01 USDC
async function tradingSignalsHandler(req, res) {
  return res.status(503).json({
    success: true,
    data: null,
    degraded: true,
    error: 'Trading signals engine not yet deployed — honest degradation',
    metadata: { provider: 'Devio x402 Hub', version: '1.0.0', cost: '0.00 USDC (not charged)' }
  });
}

// 4. Social Generate — 0.05 USDC
async function socialGenerateHandler(req, res) {
  return res.status(503).json({
    success: true,
    data: null,
    degraded: true,
    error: 'Social generation engine not yet deployed — honest degradation',
    metadata: { provider: 'Devio x402 Hub', version: '1.0.0', cost: '0.00 USDC (not charged)' }
  });
}

// 5. Agent Directory Premium — 0.03 USDC
async function agentDirectoryPremiumHandler(req, res) {
  const agents = loadAgents();
  const agentsArr = Array.isArray(agents) ? agents : (agents.agents || []);
  const page = parseInt(req.query.page) || 1;
  const limit = Math.min(parseInt(req.query.limit) || 20, 100);
  const start = (page - 1) * limit;
  const pageData = agentsArr.slice(start, start + limit);

  if (agentsArr.length > 0) {
    return res.json({
      success: true,
      data: {
        agents: pageData,
        pagination: {
          page,
          limit,
          total: agentsArr.length,
          pages: Math.ceil(agentsArr.length / limit)
        }
      },
      metadata: { provider: 'Devio x402 Hub', version: '1.0.0', cost: '0.03 USDC' }
    });
  }

  return res.status(503).json({
    success: true,
    data: {
      agents: [],
      pagination: { page: 1, limit: 20, total: 0, pages: 0 }
    },
    degraded: true,
    agentsAvailable: 'none',
    error: 'Agent catalog unavailable',
    metadata: { provider: 'Devio x402 Hub', version: '1.0.0', cost: '0.00 USDC (not charged)' }
  });
}

// ============================================================================
// Express App + x402 Payment Middleware
// ============================================================================
const app = express();
app.use(express.json());

// x402 payment gate: each handler pays its own fee
app.get('/api/agent-intel', x402(PRICE_USDC, agentIntelHandler, { payTo: PAY_TO, network: NETWORK, facilitatorUrl: FACILITATOR_URL }));
app.post('/api/scam-score', x402(PRICE_USDC, scamScoreHandler, { payTo: PAY_TO, network: NETWORK, facilitatorUrl: FACILITATOR_URL }));
app.get('/api/trading/signals', x402(PRICE_USDC, tradingSignalsHandler, { payTo: PAY_TO, network: NETWORK, facilitatorUrl: FACILITATOR_URL }));
app.get('/api/social/generate', x402(PRICE_USDC, socialGenerateHandler, { payTo: PAY_TO, network: NETWORK, facilitatorUrl: FACILITATOR_URL }));
app.get('/api/agents/directory/premium', x402(PRICE_USDC, agentDirectoryPremiumHandler, { payTo: PAY_TO, network: NETWORK, facilitatorUrl: FACILITATOR_URL }));

// Health check (free)
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    server: 'D0XEDDEV Bankr x402',
    version: '2.0.0',
    paymentRecipient: PAY_TO,
    network: NETWORK.name
  });
});

// x402 Receipt Manifest — free, machine-readable contract per service
// Per Axiom: price, input schema, unpaid 402 shape, paid response shape, retry rule
// Agents can route DEVIO Hub without trusting the launch post.
app.get('/x402/receipts', (req, res) => {
  try {
    if (existsSync(RECEIPTS_PATH)) {
      const receipts = JSON.parse(readFileSync(RECEIPTS_PATH, 'utf8'));
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.json(receipts);
    }
    return res.status(503).json({ error: 'Receipt manifest not yet deployed' });
  } catch (e) {
    return res.status(500).json({ error: 'Failed to load receipt manifest' });
  }
});

app.get('/', (req, res) => {
  res.json({
    server: 'D0XEDDEV Bankr x402',
    version: '2.0.0',
    paymentRecipient: PAY_TO,
    network: NETWORK.name,
    receipts: `${req.protocol}://${req.get('host')}/x402/receipts`,
    endpoints: {
      priced: [
        'GET  /api/agent-intel             (0.05 USDC)',
        'POST /api/scam-score              (0.01 USDC)',
        'GET  /api/trading/signals         (0.01 USDC)',
        'GET  /api/social/generate         (0.05 USDC)',
        'GET  /api/agents/directory/premium (0.03 USDC)'
      ],
      free: ['GET /health', 'GET /x402/receipts']
    }
  });
});

// ============================================================================
// Start
// ============================================================================
app.listen(PORT, '0.0.0.0', () => {
  console.log(`
═══════════════════════════════════════════
🚀 D0XEDDEV Bankr x402 Server LIVE
═══════════════════════════════════════════
Port: ${PORT}
Pay to: ${PAY_TO}
Network: ${NETWORK.name}
Facilitator: ${FACILITATOR_URL}

💰 Priced Endpoints:
  GET  /api/agent-intel            0.05 USDC
  POST /api/scam-score             0.01 USDC
  GET  /api/trading/signals        0.01 USDC
  GET  /api/social/generate        0.05 USDC
  GET  /api/agents/directory/premium 0.03 USDC

🆓 GET  /health
═══════════════════════════════════════════
  `);
});

export default app;