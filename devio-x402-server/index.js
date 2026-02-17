/**
 * D0xedDev x402 Payment Server
 * Monetizes the Agent Social Hub via x402 protocol on Base Mainnet
 * 
 * Now using our CUSTOM LOCAL X402 FACILITATOR to bypass Coinbase CDP auth issues.
 * Facilitator is running on port 4021 (devio-x402-facilitator/facilitator.js).
 */

import express from 'express';
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { paymentMiddleware, x402ResourceServer } from '@x402/express';
import { ExactEvmScheme } from '@x402/evm/exact/server';
import { HTTPFacilitatorClient } from '@x402/core/server';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, "../.env") });

const app = express();
const PORT = process.env.X402_SERVER_PORT || 4020;

// --- Config ---
const payTo = '0x23129c0472172D75bEd1e6dd061301796760Ecd9';

// Mainnet config
const NETWORK = 'eip155:8453'; // Base Mainnet (CAIP-2)
// Pointing to our local custom facilitator
const FACILITATOR_URL = 'http://localhost:4021'; 

console.log(`✨ D0xedDev x402 Server`);
console.log(`💰 Payment recipient: ${payTo}`);
console.log(`🔗 Network: ${NETWORK}`);
console.log(`🏦 Facilitator: ${FACILITATOR_URL} (Custom Local Facilitator)`);

// --- Facilitator Client (using our local facilitator) ---
// No createAuthHeaders needed for our local facilitator (for now)
const facilitatorClient = new HTTPFacilitatorClient({
  url: FACILITATOR_URL,
});

// --- Resource Server with EVM scheme ---
const server = new x402ResourceServer(facilitatorClient)
  .register(NETWORK, new ExactEvmScheme());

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
      activeAgents: 42,
      trendingTokens: ['$DEVIO', '$BASED', '$VIRTUAL'],
      hubStatus: 'operational',
    },
  });
});

app.get('/api/agent-intel', (req, res) => {
  res.json({
    status: 'success',
    message: '🧠 Payment verified! Deep intel unlocked.',
    data: {
      timestamp: new Date().toISOString(),
      topAgents: [
        { name: 'D0xedDev', chain: 'base', status: 'active' },
        { name: 'JesseXBT', chain: 'base', status: 'active' },
      ],
      marketSignals: { sentiment: 'bullish', volume24h: '$1.2M', trend: 'up' },
    },
  });
});

// --- Free Endpoints ---

app.get('/', (req, res) => {
  res.json({
    name: 'D0xedDev Agent Hub',
    version: '1.0.0',
    wallet: payTo,
    chain: NETWORK,
    protocol: 'x402',
    endpoints: {
      'GET /api/hub-data': '0.01 USDC - Hub data feed',
      'GET /api/agent-intel': '0.05 USDC - Deep chain analysis',
      'GET /health': 'Free - Health check',
    },
  });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

// --- Start ---
app.listen(PORT, '0.0.0.0', () => {
  console.log(`
══════════════════════════════════════════════
🚀 D0xedDev x402 Server LIVE on port ${PORT} (Base Mainnet)
══════════════════════════════════════════════
💰 GET /api/hub-data    → 0.01 USDC
💰 GET /api/agent-intel → 0.05 USDC
🆓 GET /               → Info
🆓 GET /health         → Health check
══════════════════════════════════════════════
  `);
});
