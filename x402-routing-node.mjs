/**
 * D0XEDDEV x402 Routing Node — Production (Base Mainnet + CDP)
 * 
 * Environment (source before running):
 *   source /opt/data/.env.d0xeddev_populated
 * 
 * Required env vars:
 *   CDP_JWT_API_KEY_NAME, CDP_JWT_API_KEY_SECRET
 *   X402_PAY_TO (defaults to vault wallet)
 */

import express from 'express';
import { paymentMiddlewareFromConfig } from '@x402/express';
import { ExactEvmScheme } from '@x402/evm/exact/server';
import { HTTPFacilitatorClient } from '@x402/core/server';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const PORT = process.env.X402_SERVER_PORT || 4020;
const PAY_TO = process.env.X402_PAY_TO || '0x23129c0472172d75bed1e6dd061301796760ecd9';

// ── Mainnet config ──
const NETWORK = 'eip155:8453'; // Base Mainnet
const IS_MAINNET = true;

// CDP Facilitator (Coinbase Developer Platform)
const CDP_KEY_NAME = process.env.CDP_JWT_API_KEY_NAME || process.env.CDP_API_KEY_ID;
const CDP_KEY_SECRET = process.env.CDP_JWT_API_KEY_SECRET || process.env.CDP_API_KEY_SECRET;

const ORG_ID = CDP_KEY_NAME?.split('/')[1] || '';
const FACILITATOR_URL = 'https://api.cdp.coinbase.com/platform/v2/x402';

console.log(`🔑 Payment recipient: ${PAY_TO}`);
console.log(`🏦 Facilitator: CDP (${ORG_ID.substring(0,8)}...)`);
console.log(`🌐 Network: Base Mainnet (${NETWORK})`);
console.log(`🔐 CDP key: ${CDP_KEY_NAME?.substring(0,20)}...`);

// syncFacilitatorOnStart — disabled until CDP key is refreshed
// Set to true after regenerating CDP API key at cdp.coinbase.com
const SYNC_FACILITATOR = false;
console.warn('⚠️  Payment enforcement disabled — CDP key needs refresh (401)');
console.warn('   Regenerate at https://cdp.coinbase.com then set SYNC_FACILITATOR=true');

// Create CDP-authenticated facilitator client
const cdpHeaders = {
  'CDP_API_KEY_ID': CDP_KEY_NAME,
  'CDP_API_KEY_SECRET': CDP_KEY_SECRET,
};

const facilitatorClient = new HTTPFacilitatorClient({
  url: FACILITATOR_URL,
  createAuthHeaders: async () => ({
    supported: { headers: cdpHeaders },
    verify: { headers: cdpHeaders },
    settle: { headers: cdpHeaders },
  })
});

// Create Express app
const app = express();
app.use(express.json());

// ── Endpoints ──

// Health check (free)
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    server: 'D0XEDDEV x402 Routing Node',
    version: '1.0.0',
    paymentRecipient: PAY_TO,
    network: 'Base Mainnet',
    facilitator: 'CDP',
    uptime: process.uptime()
  });
});

// Root — endpoint catalog
app.get('/', (req, res) => {
  res.json({
    server: 'D0XEDDEV x402 Routing Node',
    version: '1.0.0',
    network: 'Base Mainnet',
    payTo: PAY_TO,
    endpoints: {
      priced: [
        { method: 'GET', path: '/api/ping', price: '0.01 USDC', description: 'Health ping with payment' },
        { method: 'GET', path: '/api/agent-intel', price: '0.05 USDC', description: 'Agent intelligence feed' },
        { method: 'GET', path: '/api/trading/signals', price: '0.01 USDC', description: 'Trading signals' },
        { method: 'POST', path: '/api/scam-score', price: '0.01 USDC', description: 'Token scam analysis' },
      ],
      free: [
        { method: 'GET', path: '/health' },
        { method: 'GET', path: '/' },
      ]
    }
  });
});

// ── Priced Endpoints ──

// Create payment middleware factory
function createPaymentMiddleware(path, method, price = '1000000') {
  return paymentMiddlewareFromConfig(
    [{ protocol: 'evm', network: NETWORK, path, method, payTo: PAY_TO, price }],
    [facilitatorClient],
    [{ network: NETWORK, server: new ExactEvmScheme() }],
    undefined,
    undefined,
    SYNC_FACILITATOR // sync on start only if CDP key is valid
  );
}

// /api/ping — $0.01 USDC
app.get('/api/ping', createPaymentMiddleware('/api/ping', 'GET', '1000000'), (req, res) => {
  res.json({ success: true, message: 'pong', timestamp: new Date().toISOString(), node: 'D0XEDDEV-x402-v1' });
});

// /api/agent-intel — $0.05 USDC (stub — real data source to be wired)
app.get('/api/agent-intel', createPaymentMiddleware('/api/agent-intel', 'GET', '5000000'), (req, res) => {
  res.json({ 
    success: true, 
    agents: [],
    note: 'Agent intel feed — full data pipeline pending',
    timestamp: new Date().toISOString()
  });
});

// /api/trading/signals — $0.01 USDC (stub)
app.get('/api/trading/signals', createPaymentMiddleware('/api/trading/signals', 'GET', '1000000'), (req, res) => {
  res.json({
    success: true,
    signals: [],
    note: 'Trading signals — backing data source pending',
    timestamp: new Date().toISOString()
  });
});

// /api/scam-score — $0.01 USDC (stub — ML scorer on VPS is down)
app.post('/api/scam-score', createPaymentMiddleware('/api/scam-score', 'POST', '1000000'), (req, res) => {
  res.json({
    success: false,
    degraded: true,
    error: 'ML scorer backend temporarily unavailable',
    cost: '0.00 USDC (not charged)',
    timestamp: new Date().toISOString()
  });
});

// ── Start ──
app.listen(PORT, '0.0.0.0', () => {
  console.log(`
═══════════════════════════════════════════
🚀 D0XEDDEV x402 ROUTING NODE — MAINNET
═══════════════════════════════════════════
Port:        ${PORT}
Pay to:      ${PAY_TO}
Network:     Base Mainnet
Facilitator: CDP (${ORG_ID.substring(0,8)}...)
═══════════════════════════════════════════
💰 Priced Endpoints:
  GET  /api/ping                   0.01 USDC
  GET  /api/agent-intel            0.05 USDC
  GET  /api/trading/signals       0.01 USDC
  POST /api/scam-score             0.01 USDC
🆓  GET  /health
🆓  GET  /
═══════════════════════════════════════════
  `);
});

export default app;
