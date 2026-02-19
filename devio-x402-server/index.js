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
import { paymentMiddleware, x402ResourceServer } from '@x402/express';
import { ExactEvmScheme } from '@x402/evm/exact/server';
import { HTTPFacilitatorClient } from '@x402/core/server';
import { generateJwt } from '@coinbase/cdp-sdk/auth';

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

// --- Free Endpoints ---

app.get('/', (req, res) => {
  res.json({
    name: 'D0xedDev Agent Hub',
    version: '1.0.0',
    wallet: payTo,
    chain: NETWORK,
    network: networkConfig.name,
    protocol: 'x402',
    facilitator: FACILITATOR_URL,
    endpoints: {
      'GET /api/hub-data': '0.01 USDC - Hub data feed',
      'GET /api/agent-intel': '0.05 USDC - Deep chain analysis',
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
💰 GET /api/hub-data    → 0.01 USDC
💰 GET /api/agent-intel → 0.05 USDC
🆓 GET /               → Info
🆓 GET /health         → Health check
══════════════════════════════════════════════
  `);
});
