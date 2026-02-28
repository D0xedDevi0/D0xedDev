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
import { verifyMessage, JsonRpcProvider, Contract, formatEther, formatUnits, id as ethersId, zeroPadValue } from 'ethers';
import { paymentMiddleware, x402ResourceServer } from '@x402/express';
import { ExactEvmScheme } from '@x402/evm/exact/server';
import { HTTPFacilitatorClient } from '@x402/core/server';
import { generateJwt } from '@coinbase/cdp-sdk/auth';
import * as Sentry from '@sentry/node';
import prisma from './lib/prisma.js';
import { getDEVIOPrice, calculateDEVIOAmount } from './lib/token-pricing.js';
import { verifyUSDCTransfer, verifyDEVIOTransfer } from './lib/token-payment.js';
import { recordPaymentAndPayout, getAgentEarnings } from './lib/agent-payout.js';
import { routeTask } from './lib/multi-agent/router.js';
import { validateHandoffRequest } from './lib/multi-agent/schema.js';
import { createTask, applyHandoff } from './lib/multi-agent/state-store.js';
import { notifyAgent } from './lib/multi-agent/webhook.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, "../.env") });

// --- Sentry Error Tracking ---
Sentry.init({
  dsn: process.env.SENTRY_DSN_BACKEND,
  environment: process.env.NODE_ENV || 'production',
  tracesSampleRate: 0.1,
  release: process.env.GIT_COMMIT_SHA || 'unknown',
  integrations: [
    Sentry.expressIntegration(),
  ],
});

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
    const rawSecret = process.env.CDP_JWT_API_KEY_SECRET;
    // Normalize PEM key: replace literal \n with real newlines.
    // Always applies — safe because valid PEM keys never contain a literal backslash-n.
    const normalizedSecret = rawSecret.replace(/\\n/g, '\n');
    cdpKey = {
      name: process.env.CDP_JWT_API_KEY_NAME,
      privateKey: normalizedSecret,
    };
    console.log(`🔑 CDP key loaded from environment variables.`);
  } else {
    const cdpKeyPath = resolve(__dirname, '../CDP_API_KEY.json');
    if (existsSync(cdpKeyPath)) {
      const rawKey = JSON.parse(readFileSync(cdpKeyPath, 'utf-8'));
      cdpKey = {
        name: rawKey.name,
        // Normalize PEM key: replace literal \n with real newlines.
        // Always applies — safe because valid PEM keys never contain a literal backslash-n.
        privateKey: (rawKey.privateKey || '').replace(/\\n/g, '\n'),
      };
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
  if (!cdpKey) {
    throw new Error('CDP API key not loaded. Set CDP_JWT_API_KEY_NAME and CDP_JWT_API_KEY_SECRET environment variables.');
  }

  // Validate PEM key format before attempting JWT generation
  const pemOk = cdpKey.privateKey && (
    cdpKey.privateKey.includes('-----BEGIN EC PRIVATE KEY-----') ||
    cdpKey.privateKey.includes('-----BEGIN PRIVATE KEY-----')
  );
  if (!pemOk) {
    throw new Error(
      'CDP private key does not appear to be a valid PEM key. ' +
      'Ensure CDP_JWT_API_KEY_SECRET contains a full PEM-formatted EC private key. ' +
      'If set in .env, newlines must be real newlines or escaped as \\n.'
    );
  }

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
    console.log(`🔐 JWT generated for ${method} ${urlObj.pathname} (key: ${cdpKey.name.substring(0, 30)}...)`);
    return { Authorization: `Bearer ${jwt}` };
  } catch (error) {
    const pemHeader = cdpKey.privateKey.includes('-----BEGIN EC PRIVATE KEY-----')
      ? '-----BEGIN EC PRIVATE KEY-----'
      : cdpKey.privateKey.includes('-----BEGIN PRIVATE KEY-----')
        ? '-----BEGIN PRIVATE KEY-----'
        : 'unrecognized PEM header';
    console.error('❌ JWT generation failed:', error.message);
    console.error('   Key name:', cdpKey.name);
    console.error('   Key PEM header:', pemHeader);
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

// --- Simple revenue data cache (avoids hammering Alchemy on each request) ---
let revenueCache = null;
let revenueCacheTs = 0;
const REVENUE_CACHE_TTL = 60_000; // 1 minute

// USDC contract on Base Mainnet
const USDC_ADDRESS = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const USDC_ABI = ['function balanceOf(address) view returns (uint256)'];

// Map payment amount → endpoint label (best-guess from amount)
function guessEndpoint(amount) {
  if (amount === 0.05) return '/api/agent-intel';
  if (amount === 0.02) return '/api/trading/positions or /api/tasks';
  if (amount === 0.01) return '/api/hub-data, /api/agents/:id, /api/tasks/:id, or /api/scam-score';
  return 'unknown';
}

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

// Set Sentry user context from wallet address when available
app.use((req, _res, next) => {
  const wallet = req.body?.wallet || req.query?.wallet;
  if (wallet) {
    Sentry.setUser({ id: wallet });
  } else {
    Sentry.setUser({ id: 'anonymous' });
  }
  next();
});

// --- Free: trading engine stats summary (registered before payment middleware to bypass gating) ---
app.get('/api/trading/stats', async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  try {
    const positionsPath = resolve(__dirname, '../skills/trading-engine/data/positions.json');
    const raw = await readFile(positionsPath, 'utf-8');
    const data = JSON.parse(raw);
    res.json({
      status: 'success',
      data: {
        openPositionCount: (data.openPositions ?? []).length,
        stats: data.stats ?? { totalTrades: 0, winRate: 0, totalPnlEth: 0 },
      },
    });
  } catch {
    // Return zero stats if data file is not yet initialised
    res.json({
      status: 'success',
      data: {
        openPositionCount: 0,
        stats: { totalTrades: 0, winRate: 0, totalPnlEth: 0 },
      },
    });
  }
});

// --- Free: task count summary (registered before payment middleware to bypass gating) ---
app.get('/api/tasks/count', async (req, res) => {
  try {
    const [pending, assigned, in_progress, completed, failed] = await Promise.all([
      prisma.task.count({ where: { status: 'pending' } }),
      prisma.task.count({ where: { status: 'assigned' } }),
      prisma.task.count({ where: { status: 'in_progress' } }),
      prisma.task.count({ where: { status: 'completed' } }),
      prisma.task.count({ where: { status: 'failed' } }),
    ]);
    res.json({
      status: 'success',
      data: {
        pending,
        assigned,
        in_progress,
        completed,
        failed,
        total: pending + assigned + in_progress + completed + failed,
      },
    });
  } catch (err) {
    console.error('GET /api/tasks/count error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch task counts.' });
  }
});

// --- Free: x402 revenue dashboard endpoint (registered before payment middleware) ---
app.get('/api/revenue', async (req, res) => {
  if (!checkRateLimit(req.ip, 10, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }

  const alchemyKey = process.env.ALCHEMY_API_KEY;
  if (!alchemyKey) {
    return res.status(503).json({
      status: 'error',
      message: 'ALCHEMY_API_KEY not configured. Set it in .env to enable revenue tracking.',
    });
  }

  // Return cached data if fresh
  if (revenueCache && Date.now() - revenueCacheTs < REVENUE_CACHE_TTL) {
    return res.json(revenueCache);
  }

  try {
    const provider = new JsonRpcProvider(
      `https://base-mainnet.g.alchemy.com/v2/${alchemyKey}`
    );

    // Fetch wallet balances and current block in parallel
    const usdcContract = new Contract(USDC_ADDRESS, USDC_ABI, provider);
    const [ethBalanceWei, usdcBalanceRaw, currentBlock] = await Promise.all([
      provider.getBalance(payTo),
      usdcContract.balanceOf(payTo),
      provider.getBlockNumber(),
    ]);

    // Scan last 10 000 blocks (~5.5 h on Base at 2 s/block) for USDC transfers to our wallet
    const WINDOW_BLOCKS = 10_000;
    const fromBlock = currentBlock - WINDOW_BLOCKS;
    const transferTopic = ethersId('Transfer(address,address,uint256)');
    const addressTopic = zeroPadValue(payTo.toLowerCase(), 32);

    const logs = await provider.getLogs({
      address: USDC_ADDRESS,
      topics: [transferTopic, null, addressTopic],
      fromBlock,
      toBlock: currentBlock,
    });

    const recentTransfers = logs.map((log) => {
      const amount = parseFloat(formatUnits(log.data, 6));
      return {
        amount,
        endpoint: guessEndpoint(amount),
        blockNumber: log.blockNumber,
        txHash: log.transactionHash,
      };
    });

    const totalRevenue = recentTransfers.reduce((sum, t) => sum + t.amount, 0);

    const result = {
      status: 'success',
      data: {
        timestamp: new Date().toISOString(),
        wallet: payTo,
        network: networkConfig.name,
        balance: {
          eth: formatEther(ethBalanceWei),
          usdc: formatUnits(usdcBalanceRaw, 6),
        },
        revenue: {
          windowBlocks: WINDOW_BLOCKS,
          windowHours: Math.round((WINDOW_BLOCKS * 2) / 3600 * 10) / 10,
          total: Math.round(totalRevenue * 1_000_000) / 1_000_000,
          transferCount: recentTransfers.length,
        },
        recentTransfers: recentTransfers.slice(-20).reverse(),
      },
    };

    revenueCache = result;
    revenueCacheTs = Date.now();
    res.json(result);
  } catch (err) {
    console.error('GET /api/revenue error:', err.message);
    res.status(503).json({ status: 'error', message: 'Failed to fetch revenue data from blockchain.' });
  }
});

// ── Dual-token pricing endpoint ──────────────────────────────────────────────
// Endpoint pricing in USDC (used for both USDC and $DEVIO quote calculations)
const ENDPOINT_PRICING = {
  '/api/hub-data':          { usdc: 0.01, description: 'D0xedDev Agent Hub - Premium Data Feed' },
  '/api/agent-intel':       { usdc: 0.05, description: 'D0xedDev Agent Intel - Deep Chain Analysis' },
  '/api/trading/positions': { usdc: 0.02, description: 'Full trading positions with P&L' },
  '/api/trading/signals':   { usdc: 0.01, description: 'Latest scanner signals' },
  '/api/scam-score':        { usdc: 0.01, description: 'ML scam probability scoring' },
  '/api/agents/:id':        { usdc: 0.01, description: 'Full agent details' },
  '/api/tasks':             { usdc: 0.02, description: 'Task list with filters' },
  '/api/tasks/:id':         { usdc: 0.01, description: 'Task detail & handoff chain' },
};

// GET /api/pricing/:endpoint — returns current USDC and $DEVIO prices for an endpoint
app.get('/api/pricing/:endpoint(*)', async (req, res) => {
  const endpoint = `/${req.params.endpoint}`;
  const pricing = ENDPOINT_PRICING[endpoint];

  if (!pricing) {
    return res.status(404).json({ status: 'error', message: 'Endpoint not found in pricing table.' });
  }

  try {
    const devioPrice = await getDEVIOPrice();
    const devioAmount = pricing.usdc / devioPrice;

    res.json({
      status: 'success',
      data: {
        endpoint,
        description: pricing.description,
        pricing: {
          usdc: { amount: pricing.usdc, symbol: 'USDC' },
          devio: {
            amount: Math.ceil(devioAmount), // round up so users always cover the USDC equivalent
            symbol: 'DEVIO',
            price: `$${devioPrice.toFixed(6)}`,
          },
        },
      },
    });
  } catch (err) {
    console.error('GET /api/pricing error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to calculate pricing.' });
  }
});

// POST /api/pay — verify an on-chain USDC or $DEVIO transfer and issue a 60-minute access proof
app.post('/api/pay', async (req, res) => {
  if (!checkRateLimit(req.ip, 10, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  const { endpoint, token, txHash, fromAddress } = req.body;

  if (!endpoint || !token || !txHash || !fromAddress) {
    return res.status(400).json({ status: 'error', message: '"endpoint", "token", "txHash", and "fromAddress" are required.' });
  }
  if (token !== 'USDC' && token !== 'DEVIO') {
    return res.status(400).json({ status: 'error', message: '"token" must be "USDC" or "DEVIO".' });
  }

  const pricing = ENDPOINT_PRICING[endpoint];
  if (!pricing) {
    return res.status(400).json({ status: 'error', message: 'Unknown endpoint.' });
  }

  const treasuryAddress = process.env.X402_PAYMENT_ADDRESS;
  if (!treasuryAddress) {
    return res.status(503).json({ status: 'error', message: 'Treasury address not configured.' });
  }

  try {
    let verified = false;

    if (token === 'USDC') {
      verified = await verifyUSDCTransfer(fromAddress, treasuryAddress, String(pricing.usdc), txHash);
    } else {
      const devioAmount = await calculateDEVIOAmount(pricing.usdc);
      verified = await verifyDEVIOTransfer(fromAddress, treasuryAddress, String(devioAmount), txHash);
    }

    if (!verified) {
      return res.status(402).json({ status: 'error', message: 'Payment verification failed.' });
    }

    // Agent revenue sharing: find an active agent handling this endpoint and pay 5% commission
    try {
      const endpointBase = endpoint.replace(/\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, '/:id'); // normalise UUIDs
      const activeAgent = await prisma.agent.findFirst({
        where: { status: 'active' },
        orderBy: { created_at: 'desc' },
        select: { id: true },
      });
      if (activeAgent) {
        await recordPaymentAndPayout({
          paymentAmount: pricing.usdc,
          paymentToken: token,
          paymentHash: txHash,
          agentId: activeAgent.id,
          endpoint: endpointBase,
          payer: fromAddress,
        });
      }
    } catch (payoutErr) {
      // Payout errors must never block the payment response
      console.error('⚠️  Agent payout error (non-fatal):', payoutErr.message);
    }

    const now = Date.now();
    const proof = {
      endpoint,
      wallet: fromAddress,
      token,
      txHash,
      timestamp: now,
      expiresAt: now + 3_600_000,
    };

    const encodedProof = Buffer.from(JSON.stringify(proof)).toString('base64');

    res.json({
      status: 'success',
      proof: encodedProof,
      expiresIn: 3600,
      message: `Payment verified! Access ${endpoint} for 60 minutes.`,
    });
  } catch (err) {
    console.error('POST /api/pay error:', err.message);
    res.status(500).json({ status: 'error', message: 'Payment verification failed.' });
  }
});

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
      'GET /api/tasks': {
        accepts: [
          {
            scheme: 'exact',
            price: '$0.02',
            network: NETWORK,
            payTo,
          },
        ],
        description: 'D0xedDev Multi-Agent Hub - Task List',
        mimeType: 'application/json',
      },
      'GET /api/tasks/:id': {
        accepts: [
          {
            scheme: 'exact',
            price: '$0.01',
            network: NETWORK,
            payTo,
          },
        ],
        description: 'D0xedDev Multi-Agent Hub - Task Detail & Handoff Chain',
        mimeType: 'application/json',
      },
      'POST /api/scam-score': {
        accepts: [
          {
            scheme: 'exact',
            price: '$0.01',
            network: NETWORK,
            payTo,
          },
        ],
        description: 'D0xedDev ML Scam Detector - Token Scam Score',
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
    const agents = await prisma.agent.findMany({
      where,
      orderBy: { created_at: 'desc' },
      select: { id: true, name: true, capabilities: true, status: true, version: true, created_at: true },
    });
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

    // Revenue sharing: agent earns 5% of the 0.01 USDC x402 payment for their profile
    try {
      const paymentHeader = req.headers['x-payment'];
      const paymentRef = paymentHeader
        ? Buffer.from(paymentHeader, 'base64').slice(0, 32).toString('hex')
        : `x402-${req.params.id}-${Date.now()}`;
      // Validate payer: accept only a header that looks like an EVM address
      const rawPayer = req.headers['x-payment-payer'];
      const payer = rawPayer && /^0x[0-9a-fA-F]{40}$/.test(rawPayer) ? rawPayer : 'unknown';
      await recordPaymentAndPayout({
        paymentAmount: 0.01,
        paymentToken: 'USDC',
        paymentHash: paymentRef,
        agentId: agent.id,
        endpoint: '/api/agents/:id',
        payer,
      });
    } catch (payoutErr) {
      // Payout errors must never block the API response
      console.error('⚠️  Agent payout error (non-fatal):', payoutErr.message);
    }

    res.json({ status: 'success', message: '🎉 Payment verified! Full agent details unlocked.', data: agent });
  } catch (err) {
    console.error('GET /api/agents/:id error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch agent.' });
  }
});

// GET /api/agents/:id/earnings — public earnings summary for an agent
app.get('/api/agents/:id/earnings', async (req, res) => {
  try {
    const earnings = await getAgentEarnings(req.params.id);
    if (!earnings) {
      return res.status(404).json({ status: 'error', message: 'Agent not found.' });
    }
    res.json({ status: 'success', data: earnings });
  } catch (err) {
    console.error('GET /api/agents/:id/earnings error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch agent earnings.' });
  }
});

// POST /api/agents — create a new agent (requires wallet signature)
app.post('/api/agents', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  try {
    const { name, wallet, description, capabilities, endpoint_url, pricing_usdc, status, version, signature, timestamp } = req.body;
    if (!name || typeof name !== 'string' || name.trim() === '') {
      return res.status(400).json({ status: 'error', message: '"name" is required.' });
    }
    if (!wallet || typeof wallet !== 'string' || wallet.trim() === '') {
      return res.status(400).json({ status: 'error', message: '"wallet" is required.' });
    }
    if (!signature || typeof signature !== 'string') {
      return res.status(401).json({ status: 'error', message: '"signature" is required.' });
    }
    if (!timestamp || typeof timestamp !== 'number') {
      return res.status(401).json({ status: 'error', message: '"timestamp" is required.' });
    }
    if (status && status !== 'active' && status !== 'inactive') {
      return res.status(400).json({ status: 'error', message: 'Invalid status value. Must be "active" or "inactive".' });
    }
    if (capabilities !== undefined && !Array.isArray(capabilities)) {
      return res.status(400).json({ status: 'error', message: '"capabilities" must be an array of strings.' });
    }

    // Freshness check: reject timestamps outside a ±5-minute window to block replay attacks
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestamp) > 300) {
      return res.status(401).json({
        status: 'error',
        message: 'Timestamp out of allowed window (±5 min). Ensure your system clock is synced.',
      });
    }

    // Verify ECDSA signature: recover the signer and compare to the wallet being registered
    // Clients must sign the canonical message: `devio:agent:register:<wallet>:<timestampSec>`
    const expectedMessage = `devio:agent:register:${wallet.trim()}:${timestamp}`;
    let recoveredAddress;
    try {
      recoveredAddress = verifyMessage(expectedMessage, signature);
    } catch {
      return res.status(401).json({ status: 'error', message: 'Invalid signature.' });
    }
    if (recoveredAddress.toLowerCase() !== wallet.trim().toLowerCase()) {
      return res.status(403).json({ status: 'error', message: 'Signature does not match the provided wallet.' });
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

// PATCH /api/agents/:id — update an existing agent (requires wallet signature from the registered owner)
app.patch('/api/agents/:id', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  try {
    const { name, wallet, description, capabilities, endpoint_url, pricing_usdc, status, version, signature, timestamp } = req.body;

    if (!signature || typeof signature !== 'string') {
      return res.status(401).json({ status: 'error', message: '"signature" is required.' });
    }
    if (!timestamp || typeof timestamp !== 'number') {
      return res.status(401).json({ status: 'error', message: '"timestamp" is required.' });
    }
    if (status !== undefined && status !== 'active' && status !== 'inactive') {
      return res.status(400).json({ status: 'error', message: 'Invalid status value. Must be "active" or "inactive".' });
    }
    if (capabilities !== undefined && !Array.isArray(capabilities)) {
      return res.status(400).json({ status: 'error', message: '"capabilities" must be an array of strings.' });
    }

    // Freshness check: reject timestamps outside a ±5-minute window to block replay attacks
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestamp) > 300) {
      return res.status(401).json({
        status: 'error',
        message: 'Timestamp out of allowed window (±5 min). Ensure your system clock is synced.',
      });
    }

    // Fetch the existing agent to get its registered wallet
    const existing = await prisma.agent.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      return res.status(404).json({ status: 'error', message: 'Agent not found.' });
    }

    // Verify ECDSA signature: signer must match the existing agent's wallet (old wallet authorises the update)
    // Clients must sign the canonical message: `devio:agent:update:<agentId>:<timestampSec>`
    const expectedMessage = `devio:agent:update:${req.params.id}:${timestamp}`;
    let recoveredAddress;
    try {
      recoveredAddress = verifyMessage(expectedMessage, signature);
    } catch {
      return res.status(401).json({ status: 'error', message: 'Invalid signature.' });
    }
    if (recoveredAddress.toLowerCase() !== existing.wallet.toLowerCase()) {
      return res.status(403).json({ status: 'error', message: 'Signature does not match the registered agent wallet.' });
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

// DELETE /api/agents/:id — remove an agent (requires signature from agent wallet or admin wallet)
const ADMIN_WALLET = (process.env.ADMIN_WALLET || '0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e');
app.delete('/api/agents/:id', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  try {
    const { signature, timestamp } = req.body;

    if (!signature || typeof signature !== 'string') {
      return res.status(401).json({ status: 'error', message: '"signature" is required.' });
    }
    if (!timestamp || typeof timestamp !== 'number') {
      return res.status(401).json({ status: 'error', message: '"timestamp" is required.' });
    }

    // Freshness check: reject timestamps outside a ±5-minute window to block replay attacks
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestamp) > 300) {
      return res.status(401).json({
        status: 'error',
        message: 'Timestamp out of allowed window (±5 min). Ensure your system clock is synced.',
      });
    }

    // Fetch the existing agent
    const existing = await prisma.agent.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      return res.status(404).json({ status: 'error', message: 'Agent not found.' });
    }

    // Verify ECDSA signature: signer must match agent's wallet or the admin wallet
    // Clients must sign the canonical message: `devio:agent:delete:<agentId>:<timestampSec>`
    const expectedMessage = `devio:agent:delete:${req.params.id}:${timestamp}`;
    let recoveredAddress;
    try {
      recoveredAddress = verifyMessage(expectedMessage, signature);
    } catch {
      return res.status(401).json({ status: 'error', message: 'Invalid signature.' });
    }
    const isOwner = recoveredAddress.toLowerCase() === existing.wallet.toLowerCase();
    const isAdmin = recoveredAddress.toLowerCase() === ADMIN_WALLET.toLowerCase();
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ status: 'error', message: 'Signature does not match the agent wallet or admin wallet.' });
    }

    await prisma.agent.delete({ where: { id: req.params.id } });
    res.json({ status: 'success', message: 'Agent deleted.' });
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(404).json({ status: 'error', message: 'Agent not found.' });
    }
    console.error('DELETE /api/agents/:id error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to delete agent.' });
  }
});

// --- Multi-Agent Collaboration Endpoints ---

// POST /api/tasks — submit a task; auto-routes to the most capable available agent
app.post('/api/tasks', async (req, res) => {
  try {
    const { title, description, capability_required, requester_wallet } = req.body;
    if (!title || typeof title !== 'string' || title.trim() === '') {
      return res.status(400).json({ status: 'error', message: '"title" is required.' });
    }
    if (!capability_required || typeof capability_required !== 'string' || capability_required.trim() === '') {
      return res.status(400).json({ status: 'error', message: '"capability_required" is required.' });
    }
    if (!requester_wallet || typeof requester_wallet !== 'string' || requester_wallet.trim() === '') {
      return res.status(400).json({ status: 'error', message: '"requester_wallet" is required.' });
    }

    // Auto-route to the best available agent
    const agent = await routeTask(capability_required.trim());

    const task = await createTask({
      title: title.trim(),
      description: description ?? null,
      capabilityRequired: capability_required.trim(),
      requesterWallet: requester_wallet.trim(),
      assignedAgentId: agent ? agent.id : null,
    });

    const message = agent
      ? `✅ Task created and auto-routed to agent "${agent.name}".`
      : '⏳ Task queued — no capable agent available right now. It will be assigned when one registers.';

    // Notify the assigned agent via webhook (fire-and-forget)
    if (agent && task.assigned_agent) {
      notifyAgent(task.assigned_agent, task, 'task_assigned').catch(() => {});
    }

    res.status(201).json({ status: 'success', message, data: task });
  } catch (err) {
    console.error('POST /api/tasks error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to create task.' });
  }
});

// GET /api/tasks — x402-gated list of all tasks with optional filters and pagination
app.get('/api/tasks', async (req, res) => {
  try {
    const { status, capability, agent_id } = req.query;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 50));
    const skip = (page - 1) * limit;

    const where = {};
    const validStatuses = ['pending', 'assigned', 'in_progress', 'completed', 'failed'];
    if (status) {
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ status: 'error', message: `Invalid status. Must be one of: ${validStatuses.join(', ')}.` });
      }
      where.status = status;
    }
    if (capability) where.capability_required = capability;
    if (agent_id) where.assigned_agent_id = agent_id;

    const [tasks, total] = await Promise.all([
      prisma.task.findMany({
        where,
        include: { assigned_agent: true },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.task.count({ where }),
    ]);

    res.json({
      status: 'success',
      data: tasks,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.error('GET /api/tasks error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch tasks.' });
  }
});

// GET /api/tasks/:id — x402-gated full task detail with handoff chain
app.get('/api/tasks/:id', async (req, res) => {
  try {
    const task = await prisma.task.findUnique({
      where: { id: req.params.id },
      include: { assigned_agent: true },
    });
    if (!task) {
      return res.status(404).json({ status: 'error', message: 'Task not found.' });
    }
    res.json({
      status: 'success',
      message: '🎉 Payment verified! Full task detail & handoff chain unlocked.',
      data: task,
    });
  } catch (err) {
    console.error('GET /api/tasks/:id error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch task.' });
  }
});

// PATCH /api/tasks/:id/handoff — agent reports progress, completes, fails, or hands off
// Requires a wallet signature from the assigned agent to prevent unauthorised updates.
//
// The agent must sign the canonical message:
//   `devio:handoff:<taskId>:<timestampSec>`
// and include the resulting hex signature + the Unix timestamp in the request body.
app.patch('/api/tasks/:id/handoff', async (req, res) => {
  if (!checkRateLimit(req.ip, 30, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  try {
    const { valid, errors } = validateHandoffRequest(req.body);
    if (!valid) {
      return res.status(400).json({ status: 'error', message: errors.join(' ') });
    }

    const { type, agent_id, payload, signature, timestamp } = req.body;

    // Freshness check: reject timestamps outside a ±5-minute window to block replay attacks
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestamp) > 300) {
      return res.status(401).json({
        status: 'error',
        message: 'Timestamp out of allowed window (±5 min). Ensure your system clock is synced.',
      });
    }

    // Fetch the task to verify the assigned agent
    const taskCheck = await prisma.task.findUnique({
      where: { id: req.params.id },
      include: { assigned_agent: true },
    });
    if (!taskCheck) {
      return res.status(404).json({ status: 'error', message: 'Task not found.' });
    }
    if (!taskCheck.assigned_agent) {
      return res.status(403).json({
        status: 'error',
        message: 'Task has no assigned agent. Cannot apply handoff.',
      });
    }

    // Verify ECDSA signature: recover the signer and compare to assigned agent's wallet
    const expectedMessage = `devio:handoff:${req.params.id}:${timestamp}`;
    let recoveredAddress;
    try {
      recoveredAddress = verifyMessage(expectedMessage, signature);
    } catch {
      return res.status(401).json({ status: 'error', message: 'Invalid signature.' });
    }
    if (recoveredAddress.toLowerCase() !== taskCheck.assigned_agent.wallet.toLowerCase()) {
      return res.status(403).json({
        status: 'error',
        message: 'Signature does not match the assigned agent wallet.',
      });
    }

    // If it's a handoff, verify the target agent exists
    if (type === 'handoff') {
      const targetAgent = await prisma.agent.findUnique({ where: { id: payload.to_agent_id } });
      if (!targetAgent) {
        return res.status(404).json({ status: 'error', message: 'Target agent for handoff not found.' });
      }
    }

    const task = await applyHandoff(req.params.id, { type, agentId: agent_id, payload: payload ?? {} });
    if (!task) {
      return res.status(404).json({ status: 'error', message: 'Task not found.' });
    }

    // Notify the newly assigned agent when a handoff occurs (fire-and-forget)
    if (type === 'handoff' && task.assigned_agent) {
      notifyAgent(task.assigned_agent, task, 'task_handoff').catch(() => {});
    }

    res.json({ status: 'success', data: task });
  } catch (err) {
    console.error('PATCH /api/tasks/:id/handoff error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to apply handoff.' });
  }
});

// --- ML Scam Score Endpoint ---

// POST /api/scam-score — x402-gated token scam score via ML model server
app.post('/api/scam-score', async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }

  const tokenData = req.body;
  if (!tokenData || typeof tokenData !== 'object' || Object.keys(tokenData).length === 0) {
    return res.status(400).json({
      status: 'error',
      message: 'Request body must be a JSON object of token features. See docs/MULTI_AGENT.md for the full feature schema.',
    });
  }

  const mlServerUrl = process.env.ML_MODEL_SERVER_URL;
  if (!mlServerUrl) {
    return res.status(503).json({
      status: 'error',
      message: 'ML model server not configured. Set ML_MODEL_SERVER_URL in your .env and start the server with: python -m ml.server',
    });
  }

  try {
    const mlRes = await fetch(`${mlServerUrl}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(tokenData),
      signal: AbortSignal.timeout(10_000),
    });

    if (!mlRes.ok) {
      const errBody = await mlRes.json().catch(() => ({}));
      return res.status(mlRes.status).json({
        status: 'error',
        message: errBody.error ?? 'ML model server returned an error.',
      });
    }

    const result = await mlRes.json();
    res.json({
      status: 'success',
      message: '🧠 Payment verified! Scam score unlocked.',
      data: {
        timestamp: new Date().toISOString(),
        ...result,
      },
    });
  } catch (err) {
    console.error('POST /api/scam-score error:', err.message);
    res.status(503).json({
      status: 'error',
      message: 'Could not reach ML model server. Ensure it is running: python -m ml.server',
    });
  }
});

// --- Admin Endpoints ---

// Helper: verify admin wallet ECDSA signature for GET (query params) or POST (body).
// Returns { valid: true } on success, sends 401/403 and returns { valid: false } on failure.
function verifyAdmin(req, res) {
  const isGet = req.method === 'GET';
  const signature = isGet ? req.query.sig : req.body.signature;
  const timestamp = isGet ? Number(req.query.ts) : req.body.timestamp;

  if (!signature || typeof signature !== 'string') {
    res.status(401).json({ status: 'error', message: isGet ? '"sig" query param is required.' : '"signature" is required.' });
    return { valid: false };
  }
  if (!timestamp || isNaN(timestamp)) {
    res.status(401).json({ status: 'error', message: isGet ? '"ts" query param is required.' : '"timestamp" is required.' });
    return { valid: false };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - timestamp) > 300) {
    res.status(401).json({ status: 'error', message: 'Timestamp out of allowed window (±5 min).' });
    return { valid: false };
  }

  const message = `devio:admin:${req.path}:${timestamp}`;
  let recovered;
  try {
    recovered = verifyMessage(message, signature);
  } catch {
    res.status(401).json({ status: 'error', message: 'Invalid signature.' });
    return { valid: false };
  }

  if (recovered.toLowerCase() !== ADMIN_WALLET.toLowerCase()) {
    res.status(403).json({ status: 'error', message: 'Signature does not match admin wallet.' });
    return { valid: false };
  }

  return { valid: true };
}

// GET /api/admin/dashboard — aggregated stats overview
app.get('/api/admin/dashboard', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  const auth = verifyAdmin(req, res);
  if (!auth.valid) return;

  try {
    const [totalAgents, activeAgents, inactiveAgents, tasksByStatus, recentTasks, recentAgents] = await Promise.all([
      prisma.agent.count(),
      prisma.agent.count({ where: { status: 'active' } }),
      prisma.agent.count({ where: { status: 'inactive' } }),
      prisma.task.groupBy({ by: ['status'], _count: { id: true } }),
      prisma.task.findMany({
        take: 10,
        orderBy: { created_at: 'desc' },
        include: { assigned_agent: { select: { id: true, name: true } } },
      }),
      prisma.agent.findMany({
        take: 5,
        orderBy: { created_at: 'desc' },
        select: { id: true, name: true, status: true, capabilities: true, created_at: true },
      }),
    ]);

    const taskCounts = {};
    for (const row of tasksByStatus) {
      taskCounts[row.status] = row._count.id;
    }

    res.json({
      status: 'success',
      data: {
        agents: { total: totalAgents, active: activeAgents, inactive: inactiveAgents },
        tasks: taskCounts,
        recentTasks,
        recentAgents,
        uptime: process.uptime(),
        network: networkConfig,
      },
    });
  } catch (err) {
    console.error('GET /api/admin/dashboard error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch dashboard data.' });
  }
});

// GET /api/admin/tasks — full task list with handoff chains (no x402 gate)
app.get('/api/admin/tasks', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  const auth = verifyAdmin(req, res);
  if (!auth.valid) return;

  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const where = {};
    if (req.query.status) where.status = req.query.status;
    if (req.query.capability) where.capability_required = req.query.capability;
    if (req.query.agent_id) where.assigned_agent_id = req.query.agent_id;

    const [tasks, total] = await Promise.all([
      prisma.task.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
        include: { assigned_agent: true },
      }),
      prisma.task.count({ where }),
    ]);

    res.json({
      status: 'success',
      data: { tasks, total, page, limit, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.error('GET /api/admin/tasks error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch tasks.' });
  }
});

// GET /api/admin/agents/health — health check for all active agents with endpoint URLs
app.get('/api/admin/agents/health', async (req, res) => {
  if (!checkRateLimit(req.ip, 10, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  const auth = verifyAdmin(req, res);
  if (!auth.valid) return;

  try {
    const agents = await prisma.agent.findMany({
      where: { status: 'active' },
      select: { id: true, name: true, endpoint_url: true },
    });

    const results = await Promise.all(
      agents.map(async (agent) => {
        if (!agent.endpoint_url) {
          return { agent_id: agent.id, name: agent.name, endpoint_url: null, reachable: null };
        }
        const start = Date.now();
        try {
          const r = await fetch(agent.endpoint_url, { signal: AbortSignal.timeout(5000) });
          return {
            agent_id: agent.id,
            name: agent.name,
            endpoint_url: agent.endpoint_url,
            reachable: r.ok,
            response_time_ms: Date.now() - start,
          };
        } catch (e) {
          return {
            agent_id: agent.id,
            name: agent.name,
            endpoint_url: agent.endpoint_url,
            reachable: false,
            response_time_ms: Date.now() - start,
            error: e.message,
          };
        }
      }),
    );

    res.json({ status: 'success', data: results });
  } catch (err) {
    console.error('GET /api/admin/agents/health error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to check agent health.' });
  }
});

// GET /api/admin/audit-log — recent multi-agent handoff activity feed
app.get('/api/admin/audit-log', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  const auth = verifyAdmin(req, res);
  if (!auth.valid) return;

  try {
    const tasks = await prisma.task.findMany({
      take: 50,
      orderBy: { updated_at: 'desc' },
      select: {
        id: true,
        title: true,
        status: true,
        capability_required: true,
        handoff_chain: true,
        created_at: true,
        updated_at: true,
      },
    });

    const feed = [];
    for (const task of tasks) {
      const chain = Array.isArray(task.handoff_chain) ? task.handoff_chain : [];
      for (const entry of chain) {
        feed.push({
          task_id: task.id,
          task_title: task.title,
          task_status: task.status,
          capability: task.capability_required,
          ...entry,
        });
      }
    }

    // Sort chronologically descending by timestamp if present
    feed.sort((a, b) => {
      const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
      return tb - ta;
    });

    res.json({ status: 'success', data: feed });
  } catch (err) {
    console.error('GET /api/admin/audit-log error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch audit log.' });
  }
});

// --- Free Endpoints ---

// GET /debug/jwt — diagnostic endpoint: inspect current JWT auth configuration
// Only available when X402_NETWORK=mainnet (requiresAuth mode).
// Returns key metadata and a test JWT for the facilitator URL (no secret exposed).
app.get('/debug/jwt', async (req, res) => {
  if (!networkConfig.requiresAuth) {
    return res.json({
      status: 'info',
      message: 'JWT auth is not active (testnet mode uses public facilitator).',
      network: networkConfig.name,
    });
  }

  const diag = {
    network: networkConfig.name,
    facilitator: FACILITATOR_URL,
    keyLoaded: cdpKey !== null,
    keyName: cdpKey ? cdpKey.name : null,
    keyPemHeader: cdpKey
      ? (
        cdpKey.privateKey.includes('-----BEGIN EC PRIVATE KEY-----')
          ? '-----BEGIN EC PRIVATE KEY-----'
          : cdpKey.privateKey.includes('-----BEGIN PRIVATE KEY-----')
            ? '-----BEGIN PRIVATE KEY-----'
            : 'UNKNOWN (not a recognized PEM header)'
      )
      : null,
    keyHasRealNewlines: cdpKey ? cdpKey.privateKey.includes('\n') : null,
    jwtTest: null,
    jwtError: null,
  };

  if (cdpKey) {
    try {
      const urlObj = new URL(FACILITATOR_URL);
      const jwt = await generateJwt({
        apiKeyId: cdpKey.name,
        apiKeySecret: cdpKey.privateKey,
        requestMethod: 'POST',
        requestHost: urlObj.hostname,
        requestPath: urlObj.pathname,
        expiresIn: 60,
      });
      // Return header + first 20 chars of payload only (never expose full token)
      const parts = jwt.split('.');
      diag.jwtTest = {
        generated: true,
        header: parts[0] ? JSON.parse(Buffer.from(parts[0], 'base64url').toString()) : null,
        payloadPreview: parts[1]
          ? { ...JSON.parse(Buffer.from(parts[1], 'base64url').toString()), /* redact nothing - no secret in payload */ }
          : null,
      };
    } catch (err) {
      diag.jwtTest = { generated: false };
      diag.jwtError = err.message;
    }
  }

  res.json({ status: 'ok', diagnostics: diag });
});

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
      'GET /api/trading/stats': 'Free - Trading engine stats summary',
      'GET /api/agents': 'Free - Public agent list (name, capabilities, status only)',
      'GET /api/agents/:id': '0.01 USDC - Full agent details (wallet, endpoint, pricing, description)',
      'GET /api/agents/:id/earnings': 'Free - Agent earnings summary (total earned, recent payouts)',
      'POST /api/agents': 'Free - Register new agent (requires wallet signature)',
      'PATCH /api/agents/:id': 'Free - Update agent (requires wallet signature)',
      'DELETE /api/agents/:id': 'Free - Delete agent (requires agent or admin wallet signature)',
      'POST /api/tasks': 'Free - Submit a new collaboration task',
      'GET /api/tasks/count': 'Free - Task counts by status',
      'GET /api/revenue': 'Free - Revenue dashboard (balance + recent USDC transfers)',
      'GET /api/tasks': '0.02 USDC - List all tasks (paginated)',
      'GET /api/tasks/:id': '0.01 USDC - Task detail & handoff chain',
      'PATCH /api/tasks/:id/handoff': 'Free - Agent handoff update',
      'POST /api/scam-score': '0.01 USDC - ML scam score for a token',
      'GET /api/admin/dashboard': 'Admin — Dashboard overview (wallet-signed)',
      'GET /api/admin/tasks': 'Admin — Full task list with handoff chains (wallet-signed)',
      'GET /api/admin/agents/health': 'Admin — Agent health check (wallet-signed)',
      'GET /api/admin/audit-log': 'Admin — Recent multi-agent activity (wallet-signed)',
      'GET /health': 'Free - Health check',
      'GET /debug/jwt': 'Free - JWT auth diagnostics (mainnet only)',
    },
  });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), network: networkConfig.name });
});

// Sentry error handler must be registered after all routes and before the server starts
Sentry.setupExpressErrorHandler(app);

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
💰 GET /api/tasks                → 0.02 USDC
💰 GET /api/tasks/:id            → 0.01 USDC
💰 POST /api/scam-score          → 0.01 USDC
🆓 GET /api/trading/stats        → Trading stats
🆓 GET /api/agents               → Public agent list (name, capabilities, status only)
🆓 GET /api/agents/:id/earnings  → Agent earnings summary (public)
🆓 POST /api/agents              → Register agent (wallet signature required)
🆓 PATCH /api/agents/:id         → Update agent (wallet signature required)
🆓 DELETE /api/agents/:id        → Delete agent (wallet signature required)
🆓 POST /api/tasks               → Submit task (auto-routes)
🆓 GET /api/tasks/count          → Task counts by status
🆓 GET /api/revenue              → Revenue dashboard
🆓 PATCH /api/tasks/:id/handoff  → Agent handoff (signed)
🔐 GET /api/admin/dashboard      → Admin dashboard (wallet-signed)
🔐 GET /api/admin/tasks          → Admin task list (wallet-signed)
🔐 GET /api/admin/agents/health  → Admin agent health (wallet-signed)
🔐 GET /api/admin/audit-log      → Admin audit log (wallet-signed)
🆓 GET /                        → Info
🆓 GET /health                  → Health check
🔍 GET /debug/jwt               → JWT auth diagnostics (mainnet only)
══════════════════════════════════════════════
  `);
});
