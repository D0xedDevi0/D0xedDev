/**
 * D0XEDDEV Bankr x402 Server — Working version using v2.x API
 */

import express from 'express';
import { x402ResourceServer, paymentMiddleware, x402HTTPResourceServer } from '@x402/express';
import { ExactEvmScheme } from '@x402/evm/exact/server';
import { HTTPFacilitatorClient } from '@x402/core/server';

const PORT = process.env.X402_SERVER_PORT || 4020;
const PAY_TO = process.env.X402_PAY_TO || '0x23129c0472172d75bed1e6dd061301796760ecd9';

// Use testnet facilitator (public, no auth needed)
const NETWORK = 'eip155:84532'; // Base Sepolia testnet
const FACILITATOR_URL = 'https://www.x402.org/facilitator';

console.log(`🔑 Payment recipient: ${PAY_TO}`);
console.log(`🏦 Facilitator: ${FACILITATOR_URL}`);
console.log(`🌐 Network: Base Sepolia (${NETWORK})`);

// Create facilitator client
const facilitatorClient = new HTTPFacilitatorClient({ url: FACILITATOR_URL });

// Create resource server and register scheme
const resourceServer = new x402ResourceServer(facilitatorClient)
  .register(NETWORK, new ExactEvmScheme());

// Define routes
const routes = [
  {
    protocol: 'evm',
    network: NETWORK,
    path: '/api/ping',
    method: 'GET',
    description: 'Ping endpoint - 0.01 USDC',
    payTo: PAY_TO,
    maxTimeout: 60000
  },
  {
    protocol: 'evm',
    network: NETWORK,
    path: '/api/agents/directory/premium',
    method: 'GET',
    description: 'Agent directory - 0.03 USDC',
    payTo: PAY_TO,
    maxTimeout: 60000
  }
];

const app = express();
app.use(express.json());

// Health check (free)
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    server: 'D0XEDDEV Bankr x402',
    version: '1.0.0',
    paymentRecipient: PAY_TO,
    network: 'Base Sepolia (Testnet)'
  });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    server: 'D0XEDDEV Bankr x402',
    version: '1.0.0',
    endpoints: {
      priced: [
        'GET  /api/ping                   (0.01 USDC)',
        'GET  /api/agents/directory/premium (0.03 USDC)'
      ],
      free: ['GET /health']
    }
  });
});

// Ping endpoint with x402 payment
app.get('/api/ping', paymentMiddleware(routes, resourceServer), (req, res) => {
  res.json({ 
    success: true, 
    message: 'pong',
    timestamp: new Date().toISOString()
  });
});

// Agent directory with x402 payment
app.get('/api/agents/directory/premium', paymentMiddleware(routes, resourceServer), (req, res) => {
  res.json({
    success: true,
    data: {
      agents: [
        { id: 'devio', name: 'Devio', type: 'trading-agent' },
        { id: 'helixa-5287', name: 'Helixa #5287', type: 'identity-agent' }
      ],
      pagination: { page: 1, limit: 20, total: 2, pages: 1 }
    },
    metadata: { provider: 'Devio x402 Hub', version: '1.0.0', cost: '0.03 USDC' }
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`
═══════════════════════════════════════════
🚀 D0XEDDEV Bankr x402 Server LIVE
═══════════════════════════════════════════
Port: ${PORT}
Pay to: ${PAY_TO}
Network: Base Sepolia (Testnet)
Facilitator: ${FACILITATOR_URL}

💰 Priced Endpoints:
  GET  /api/ping                   0.01 USDC
  GET  /api/agents/directory/premium 0.03 USDC

🆓 GET  /health
═══════════════════════════════════════════
  `);
});

export default app;