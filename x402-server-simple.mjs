/**
 * D0XEDDEV Bankr x402 Server — Minimal working version
 * 
 * Simple x402 server with health check and one paid endpoint
 */

import express from 'express';
import { x402ResourceServer, paymentMiddleware } from '@x402/express';
import { ExactEvmScheme } from '@x402/evm/exact/server';
import { HTTPFacilitatorClient } from '@x402/core/server';

const PORT = process.env.X402_SERVER_PORT || 4020;
const PAY_TO = process.env.X402_PAY_TO || '0x23129c0472172d75bed1e6dd061301796760ecd9';

// Use testnet facilitator (public, no auth needed)
const NETWORK = 'eip155:84532'; // Base Sepolia testnet
const FACILITATOR_URL = 'https://www.x402.org/facilitator';
const PRICE_USDC = '1000000'; // 1 USDC in 6 decimals

console.log(`🔑 Payment recipient: ${PAY_TO}`);
console.log(`🏦 Facilitator: ${FACILITATOR_URL}`);
console.log(`🌐 Network: Base Sepolia (${NETWORK})`);

// Create facilitator client
const facilitatorClient = new HTTPFacilitatorClient({ url: FACILITATOR_URL });

// Create resource server and register scheme
const resourceServer = new x402ResourceServer(facilitatorClient)
  .register(NETWORK, new ExactEvmScheme());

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
      ],
      free: ['GET /health']
    }
  });
});

// Simple ping endpoint with payment
app.get('/api/ping', async (req, res, next) => {
  try {
    // Use paymentMiddleware inline
    const middleware = paymentMiddleware(
      [{ protocol: 'evm', network: NETWORK, path: '/api/ping', method: 'GET', payTo: PAY_TO, description: 'Ping' }],
      resourceServer
    );
    
    await middleware(req, res, next);
  } catch (e) {
    next(e);
  }
}, (req, res) => {
  res.json({ 
    success: true, 
    message: 'pong',
    timestamp: new Date().toISOString()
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

🆓 GET  /health
═══════════════════════════════════════════
  `);
});

export default app;