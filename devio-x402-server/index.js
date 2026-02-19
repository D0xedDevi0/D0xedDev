/**
 * D0xedDev x402 Payment Server
 * Monetizes the Agent Social Hub via x402 protocol on Base (Mainnet or Testnet)
 *
 * Set X402_NETWORK=testnet (default) for Base Sepolia with public facilitator.
 * Set X402_NETWORK=mainnet for Base Mainnet with CDP JWT auth.
 */

import express from 'express';
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync, readFileSync } from 'fs';
import { readFile } from 'fs/promises';
import { paymentMiddleware, x402ResourceServer } from '@x402/express';
import { ExactEvmScheme } from '@x402/evm/exact/server';
import { HTTPFacilitatorClient } from '@x402/core/server';
import { generateJwt } from '@coinbase/cdp-sdk/auth';
import prisma from './lib/prisma.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, "../.env") });

const app = express();
const PORT = process.env.X402_SERVER_PORT || 4020;

// --- Network Config ---
const NETWORKS = {
  mainnet: {
    caip2: 'eip155:8453',
    name: 'Base Mainnet',
    facilitator: 'https://api.cdp.coinbase.com/platform/v2/x402',
    requiresAuth: true,
  },
  testnet: {
    caip2: 'eip155:84532',
    name: 'Base Sepolia (Testnet)',
    facilitator: 'https://www.x402.org/facilitator',
    requiresAuth: false,
  },
};

const networkType = process.env.X402_NETWORK === 'mainnet' ? 'mainnet' : 'testnet';
const networkConfig = NETWORKS[networkType];
const NETWORK = networkConfig.caip2;
const FACILITATOR_URL = networkConfig.facilitator;

// --- Payment recipient ---
const payTo = process.env.X402_PAYMENT_ADDRESS || '0x23129c0472172D75bEd1e6dd061301796760Ecd9';

// --- Gracefully load CDP API key (env vars first, then JSON file) ---
let cdpKey = null;
if (networkConfig.requiresAuth) {
  if (process.env.CDP_JWT_API_KEY_NAME && process.env.CDP_JWT_API_KEY_SECRET) {
    cdpKey = {
      name: process.env.CDP_JWT_API_KEY_NAME,
      privateKey: process.env.CDP_JWT_API_KEY_SECRET,
    };
    console.log(`🔑 CDP key loaded from environment variables.`);
  } else {
    const cdpKeyPath = resolve(__dirname, '../CDP_API_KEY.json');
    if (existsSync(cdpKeyPath)) {
      cdpKey = JSON.parse(readFileSync(cdpKeyPath, 'utf-8'));
      console.log(`🔑 CDP key loaded from CDP_API_KEY.json.`);
    } else {
      console.warn(`⚠️  CDP_API_KEY.json not found and CDP_JWT_API_KEY_NAME/CDP_JWT_API_KEY_SECRET not set. JWT auth will fail.`);
    }
  }
}

console.log(`✨ D0xedDev x402 Server`);
console.log(`💰 Payment recipient: ${payTo}`);
console.log(`🔗 Network: ${networkConfig.name} (${NETWORK})`);
console.log(`🏦 Facilitator: ${FACILITATOR_URL}`);
if (networkConfig.requiresAuth) {
  console.log(`🔐 Auth: JWT with ECDSA ES256`);
} else {
  console.log(`🔓 Auth: None (public facilitator)`);
}

// --- JWT Auth Header Generator (mainnet only) ---
const createAuthHeaders = async (method, url) => {
  try {
    const urlObj = new URL(url);
    const jwt = await generateJwt({
      apiKeyId: cdpKey.name,
      apiKeySecret: cdpKey.privateKey,
      requestMethod: method,
      requestHost: urlObj.hostname,
      requestPath: urlObj.pathname,
      expiresIn: 120
    });
    return { Authorization: `Bearer ${jwt}` };
  } catch (error) {
    console.error('❌ JWT generation failed:', error.message);
    throw error;
  }
};

// --- Facilitator Client ---
const facilitatorClient = networkConfig.requiresAuth
  ? new HTTPFacilitatorClient({ url: FACILITATOR_URL, createAuthHeaders })
  : new HTTPFacilitatorClient({ url: FACILITATOR_URL });

// --- Resource Server with EVM scheme ---
const server = new x402ResourceServer(facilitatorClient)
  .register(NETWORK, new ExactEvmScheme());

// --- Simple in-memory rate limiter (for trading endpoints with file I/O) ---
const rateLimitWindows = new Map();
function checkRateLimit(ip, maxRequests = 20, windowMs = 60000) {
  const now = Date.now();
  const cutoff = now - windowMs;
  const hits = (rateLimitWindows.get(ip) || []).filter((t) => t > cutoff);
  if (hits.length >= maxRequests) return false;
  hits.push(now);
  rateLimitWindows.set(ip, hits);
  return true;
}

// --- Apply x402 Payment Middleware ---
app.use(express.json());

app.use(
  paymentMiddleware(
    {
      'GET /api/hub-data': {
        accepts: [
          {
            scheme: 'exact',
            price: '$0.01',
            network: NETWORK,
            payTo,
          },
        ],
        description: 'D0xedDev Agent Hub - Premium Data Feed',
        mimeType: 'application/json',
      },
      'GET /api/agent-intel': {
        accepts: [
          {
            scheme: 'exact',
            price: '$0.05',
            network: NETWORK,
            payTo,
          },
        ],
        description: 'D0xedDev Agent Intel - Deep Chain Analysis',
        mimeType: 'application/json',
      },
      'GET /api/trading/positions': {
        accepts: [
          {
            scheme: 'exact',
            price: '$0.02',
            network: NETWORK,
            payTo,
          },
        ],
        description: 'D0xedDev Trading Engine - Open Positions & Stats',
        mimeType: 'application/json',
      },
      'GET /api/trading/signals': {
        accepts: [
          {
            scheme: 'exact',
            price: '$0.01',
            network: NETWORK,
            payTo,
          },
        ],
        description: 'D0xedDev Trading Engine - Recent Scanner Signals',
        mimeType: 'application/json',
      },
      'GET /api/agents/:id': {
        accepts: [
          {
            scheme: 'exact',
            price: '$0.01',
            network: NETWORK,
            payTo,
          },
        ],
        description: 'D0xedDev Agent Registry - Full Agent Details',
        mimeType: 'application/json',
      },
    },
    server,
  ),
);

// --- Protected Endpoints ---

app.get('/api/hub-data', (req, res) => {
  res.json({
    status: 'success',
    message: '🎉 Payment verified! Welcome to D0xedDev Agent Hub.',
    data: {
      timestamp: new Date().toISOString(),
      hubStatus: 'operational',
      network: networkConfig.name,
      activeAgents: 0,
      trendingTokens: [],
      version: '1.0.0',
    },
  });
});

app.get('/api/agent-intel', (req, res) => {
  res.json({
    status: 'success',
    message: '🧠 Payment verified! Deep intel unlocked.',
    data: {
      timestamp: new Date().toISOString(),
      topAgents: [],
      marketSignals: { sentiment: 'neutral', volume24h: '0', trend: 'unknown' },
      scamDetectionStatus: {
        enabled: true,
        version: '1.0.0-rule-based',
        description: 'Rule-based scam detection active. ML model training begins in Phase 3.',
        checksActive: [
          'lp_locked', 'contract_verified', 'mint_function',
          'deployer_age', 'deployer_balance', 'holder_concentration',
          'liquidity_amount', 'honeypot_simulation', 'upgradeable_proxy'
        ],
      },
    },
  });
});

app.get('/api/trading/positions', async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  try {
    const positionsPath = resolve(__dirname, '../skills/trading-engine/data/positions.json');
    const raw = await readFile(positionsPath, 'utf-8');
    const data = JSON.parse(raw);
    res.json({
      status: 'success',
      message: '📈 Payment verified! Trading positions unlocked.',
      data: {
        timestamp: new Date().toISOString(),
        openPositions: data.openPositions ?? [],
        closedPositions: data.closedPositions ?? [],
        stats: data.stats ?? {},
      },
    });
  } catch {
    res.status(500).json({ status: 'error', message: 'Failed to read positions data.' });
  }
});

app.get('/api/trading/signals', async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  try {
    const signalsPath = resolve(__dirname, '../skills/trading-engine/data/signals-log.json');
    const raw = await readFile(signalsPath, 'utf-8');
    const data = JSON.parse(raw);
    const signals = (data.signals ?? []).slice(-10);
    res.json({
      status: 'success',
      message: '🔭 Payment verified! Recent scanner signals unlocked.',
      data: {
        timestamp: new Date().toISOString(),
        signals,
      },
    });
  } catch {
    res.status(500).json({ status: 'error', message: 'Failed to read signals data.' });
  }
});

// --- Agent Registry Endpoints ---

// GET /api/agents — public list with optional filtering by capability/status
app.get('/api/agents', async (req, res) => {
  try {
    const { capability, status } = req.query;
    const where = {};
    if (status) {
      if (status !== 'active' && status !== 'inactive') {
        return res.status(400).json({ status: 'error', message: 'Invalid status value. Must be "active" or "inactive".' });
      }
      where.status = status;
    }
    if (capability) {
      where.capabilities = { has: capability };
    }
    const agents = await prisma.agent.findMany({ where, orderBy: { created_at: 'desc' } });
    res.json({ status: 'success', data: agents });
  } catch (err) {
    console.error('GET /api/agents error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch agents.' });
  }
});

// GET /api/agents/:id — x402-gated full details
app.get('/api/agents/:id', async (req, res) => {
  try {
    const agent = await prisma.agent.findUnique({ where: { id: req.params.id } });
    if (!agent) {
      return res.status(404).json({ status: 'error', message: 'Agent not found.' });
    }
    res.json({ status: 'success', message: '🎉 Payment verified! Full agent details unlocked.', data: agent });
  } catch (err) {
    console.error('GET /api/agents/:id error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch agent.' });
  }
});

// POST /api/agents — create a new agent
app.post('/api/agents', async (req, res) => {
  try {
    const { name, wallet, description, capabilities, endpoint_url, pricing_usdc, status, version } = req.body;
    if (!name || typeof name !== 'string' || name.trim() === '') {
      return res.status(400).json({ status: 'error', message: '"name" is required.' });
    }
    if (!wallet || typeof wallet !== 'string' || wallet.trim() === '') {
      return res.status(400).json({ status: 'error', message: '"wallet" is required.' });
    }
    if (status && status !== 'active' && status !== 'inactive') {
      return res.status(400).json({ status: 'error', message: 'Invalid status value. Must be "active" or "inactive".' });
    }
    if (capabilities !== undefined && !Array.isArray(capabilities)) {
      return res.status(400).json({ status: 'error', message: '"capabilities" must be an array of strings.' });
    }
    const agent = await prisma.agent.create({
      data: {
        name: name.trim(),
        wallet: wallet.trim(),
        description: description ?? null,
        capabilities: Array.isArray(capabilities) ? capabilities : [],
        endpoint_url: endpoint_url ?? null,
        pricing_usdc: pricing_usdc != null ? Number(pricing_usdc) : null,
        status: status ?? 'active',
        version: version ?? '1.0.0',
      },
    });
    res.status(201).json({ status: 'success', data: agent });
  } catch (err) {
    console.error('POST /api/agents error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to create agent.' });
  }
});

// PATCH /api/agents/:id — update an existing agent
app.patch('/api/agents/:id', async (req, res) => {
  try {
    const { name, wallet, description, capabilities, endpoint_url, pricing_usdc, status, version } = req.body;
    if (status !== undefined && status !== 'active' && status !== 'inactive') {
      return res.status(400).json({ status: 'error', message: 'Invalid status value. Must be "active" or "inactive".' });
    }
    if (capabilities !== undefined && !Array.isArray(capabilities)) {
      return res.status(400).json({ status: 'error', message: '"capabilities" must be an array of strings.' });
    }
    const data = {};
    if (name !== undefined) data.name = name;
    if (wallet !== undefined) data.wallet = wallet;
    if (description !== undefined) data.description = description;
    if (capabilities !== undefined) data.capabilities = capabilities;
    if (endpoint_url !== undefined) data.endpoint_url = endpoint_url;
    if (pricing_usdc !== undefined) data.pricing_usdc = Number(pricing_usdc);
    if (status !== undefined) data.status = status;
    if (version !== undefined) data.version = version;

    const agent = await prisma.agent.update({ where: { id: req.params.id }, data });
    res.json({ status: 'success', data: agent });
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(404).json({ status: 'error', message: 'Agent not found.' });
    }
    console.error('PATCH /api/agents/:id error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to update agent.' });
  }
});

// --- Free Endpoints ---

app.get('/', (req, res) => {
  res.json({
    name: 'D0xedDev Agent Hub',
    version: '2.0.0',
    wallet: payTo,
    chain: NETWORK,
    network: networkConfig.name,
    protocol: 'x402',
    facilitator: FACILITATOR_URL,
    endpoints: {
      'GET /api/hub-data': '0.01 USDC - Hub data feed',
      'GET /api/agent-intel': '0.05 USDC - Deep chain analysis',
      'GET /api/trading/positions': '0.02 USDC - Open positions & stats',
      'GET /api/trading/signals': '0.01 USDC - Recent scanner signals',
      'GET /api/agents': 'Free - List agents (filter by capability/status)',
      'GET /api/agents/:id': '0.01 USDC - Full agent details',
      'POST /api/agents': 'Free - Register new agent',
      'PATCH /api/agents/:id': 'Free - Update agent',
      'GET /health': 'Free - Health check',
    },
  });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), network: networkConfig.name });
});

// --- Start ---
const authLine = networkConfig.requiresAuth
  ? '🔐 Auth: CDP JWT (ECDSA ES256)'
  : '🔓 Auth: None (public facilitator)';

app.listen(PORT, '0.0.0.0', () => {
  console.log(`
══════════════════════════════════════════════
🚀 D0xedDev x402 Server LIVE on port ${PORT}
══════════════════════════════════════════════
${authLine}
🌐 Network: ${networkConfig.name}
💰 GET /api/hub-data             → 0.01 USDC
💰 GET /api/agent-intel          → 0.05 USDC
💰 GET /api/trading/positions    → 0.02 USDC
💰 GET /api/trading/signals      → 0.01 USDC
💰 GET /api/agents/:id           → 0.01 USDC
🆓 GET /api/agents               → Agent list
🆓 POST /api/agents              → Register agent
🆓 PATCH /api/agents/:id         → Update agent
🆓 GET /                        → Info
🆓 GET /health                  → Health check
══════════════════════════════════════════════
  `);
});
