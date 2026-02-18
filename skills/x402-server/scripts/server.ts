/**
 * D0xedDev x402 Payment Server
 * Monetizes the Agent Hub via x402 protocol on Base Mainnet
 * Refactored to use cdp-auth skill
 */

import express from 'express';
import { paymentMiddleware, x402ResourceServer } from '@x402/express';
import { ExactEvmScheme } from '@x402/evm/exact/server';
import { HTTPFacilitatorClient } from '@x402/core/server';
import { createCdpAuthHeaders } from '../../cdp-auth/scripts/auth-utils.js';

export interface ServerConfig {
  port?: number;
  payTo?: string;
  network?: 'mainnet' | 'testnet';
}

const DEFAULT_PORT = 4020;
const DEFAULT_PAY_TO = '0x23129c0472172D75bEd1e6dd061301796760Ecd9';

// Network configurations
const NETWORKS = {
  mainnet: {
    caip2: 'eip155:8453',
    name: 'Base Mainnet',
    facilitator: 'https://api.cdp.coinbase.com/platform/v2/x402',
    requiresAuth: true,
    status: '🚧 BLOCKED (CDP auth issue)',
  },
  testnet: {
    caip2: 'eip155:84532',
    name: 'Base Sepolia',
    facilitator: 'https://www.x402.org/facilitator',
    requiresAuth: false,
    status: '✅ WORKING',
  },
};

/**
 * Create and configure the x402 Express server
 */
export function createX402Server(config: ServerConfig = {}): express.Application {
  const app = express();
  const payTo = config.payTo || process.env.X402_PAYMENT_ADDRESS || DEFAULT_PAY_TO;
  const networkType = config.network || (process.env.X402_NETWORK as 'mainnet' | 'testnet') || 'testnet';
  const networkConfig = NETWORKS[networkType];
  const NETWORK = networkConfig.caip2;
  const FACILITATOR_URL = networkConfig.facilitator;

  console.log(`✨ D0xedDev x402 Server`);
  console.log(`💰 Payment recipient: ${payTo}`);
  console.log(`🔗 Network: ${networkConfig.name} (${NETWORK}) ${networkConfig.status}`);
  console.log(`🏦 Facilitator: ${FACILITATOR_URL}`);
  
  if (networkConfig.requiresAuth) {
    console.log(`🔐 Auth: JWT with ECDSA ES256 (via cdp-auth skill)`);
  } else {
    console.log(`🔓 Auth: None (public facilitator)`);
  }

  console.log(`DEBUG: Instantiating HTTPFacilitatorClient with URL: ${FACILITATOR_URL}`);
  // Facilitator client (with or without JWT auth)
  const facilitatorClient = networkConfig.requiresAuth
    ? new HTTPFacilitatorClient({
        url: FACILITATOR_URL,
        createAuthHeaders: async (method: string, url: string) => {
          // Ensure method and url are valid before passing to createCdpAuthHeaders
          const safeMethod = method || 'GET'; // Default to GET if undefined
          const safeUrl = url || FACILITATOR_URL; // Default to facilitator URL if undefined
          console.log(`DEBUG: Calling createCdpAuthHeaders with safeMethod: ${safeMethod}, safeUrl: ${safeUrl}`);
          return await createCdpAuthHeaders(safeMethod, safeUrl);
        },
      })
    : new HTTPFacilitatorClient({
        url: FACILITATOR_URL,
      });

  // Resource server with EVM scheme
  const server = new x402ResourceServer(facilitatorClient)
    .register(NETWORK, new ExactEvmScheme());

  // Apply x402 payment middleware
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

  // Protected endpoints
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

  // Free endpoints
  app.get('/', (req, res) => {
    res.json({
      name: 'D0xedDev Agent Hub',
      version: '1.0.0',
      wallet: payTo,
      chain: NETWORK,
      network: networkConfig.name,
      status: networkConfig.status,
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
    res.json({ status: 'ok', uptime: process.uptime(), auth: 'JWT/ECDSA' });
  });

  return app;
}

/**
 * Start the x402 server
 */
export function startServer(config: ServerConfig = {}): void {
  const app = createX402Server(config);
  const port = config.port || process.env.X402_SERVER_PORT || DEFAULT_PORT;
  const networkType = config.network || (process.env.X402_NETWORK as 'mainnet' | 'testnet') || 'testnet';
  const networkConfig = NETWORKS[networkType];

  app.listen(port, '0.0.0.0', () => {
    const authLine = networkConfig.requiresAuth
      ? '🔐 Auth: CDP JWT (ECDSA ES256 via cdp-auth)'
      : '🔓 Auth: None (public facilitator)';
    
    console.log(`
══════════════════════════════════════════════
🚀 D0xedDev x402 Server LIVE on port ${port}
══════════════════════════════════════════════
${authLine}
🌐 Network: ${networkConfig.name} ${networkConfig.status}
💰 GET /api/hub-data    → 0.01 USDC
💰 GET /api/agent-intel → 0.05 USDC
🆓 GET /               → Info
🆓 GET /health         → Health check
══════════════════════════════════════════════
    `);
  });
}
