/**
 * D0xedDev x402 Payment Server
 * Monetizes the Agent Social Hub via x402 protocol on Base Mainnet
 * 
 * NOW USING REAL CDP FACILITATOR WITH JWT AUTH! 🎉
 */

import express from 'express';
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync } from 'fs';
import { paymentMiddleware, x402ResourceServer } from '@x402/express';
import { ExactEvmScheme } from '@x402/evm/exact/server';
import { HTTPFacilitatorClient } from '@x402/core/server';
import { generateJwt } from '@coinbase/cdp-sdk/auth';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, "../.env") });

const app = express();
const PORT = process.env.X402_SERVER_PORT || 4020;

// --- Config ---
const payTo = '0x23129c0472172D75bEd1e6dd061301796760Ecd9';
const NETWORK = 'eip155:8453'; // Base Mainnet (CAIP-2)
const FACILITATOR_URL = 'https://api.cdp.coinbase.com/platform/v2/x402'; 

// Load CDP API key for JWT generation
const cdpKeyPath = resolve(__dirname, '../CDP_API_KEY.json');
const cdpKey = JSON.parse(readFileSync(cdpKeyPath, 'utf-8'));

console.log(`✨ D0xedDev x402 Server`);
console.log(`💰 Payment recipient: ${payTo}`);
console.log(`🔗 Network: ${NETWORK}`);
console.log(`🏦 Facilitator: ${FACILITATOR_URL} (CDP Production)`);
console.log(`🔐 Auth: JWT with ECDSA ES256`);

// --- JWT Auth Header Generator ---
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
    
    console.log(`🔐 Generated JWT for ${method} ${urlObj.pathname}`);
    return { Authorization: `Bearer ${jwt}` };
  } catch (error) {
    console.error('❌ JWT generation failed:', error.message);
    throw error;
  }
};

// --- Facilitator Client with JWT Auth ---
const facilitatorClient = new HTTPFacilitatorClient({
  url: FACILITATOR_URL,
  createAuthHeaders,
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
    facilitator: 'CDP Production (JWT Auth)',
    endpoints: {
      'GET /api/hub-data': '0.01 USDC - Hub data feed',
      'GET /api/agent-intel': '0.05 USDC - Deep chain analysis',
      'GET /health': 'Free - Health check',
    },
  });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), auth: 'JWT/ECDSA' });
});

// --- Start ---
app.listen(PORT, '0.0.0.0', () => {
  console.log(`
══════════════════════════════════════════════
🚀 D0xedDev x402 Server LIVE on port ${PORT}
══════════════════════════════════════════════
🔐 Auth: CDP JWT (ECDSA ES256)
🌐 Network: Base Mainnet
💰 GET /api/hub-data    → 0.01 USDC
💰 GET /api/agent-intel → 0.05 USDC
🆓 GET /               → Info
🆓 GET /health         → Health check
══════════════════════════════════════════════
  `);
});
