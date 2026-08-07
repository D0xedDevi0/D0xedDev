const express = require('express');
const app = express();

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    server: 'D0XEDDEV Bankr x402',
    version: '1.0.0',
    paymentRecipient: '0x23129c0472172d75bed1e6dd061301796760ecd9',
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
        'GET  /api/agent-intel             (0.05 USDC)',
        'POST /api/scam-score              (0.01 USDC)',
        'GET  /api/trading/signals         (0.01 USDC)',
        'GET  /api/social/generate         (0.05 USDC)',
        'GET  /api/agents/directory/premium (0.03 USDC)'
      ],
      free: ['GET /health']
    }
  });
});

const PORT = process.env.X402_SERVER_PORT || 4020;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Health server running on port ${PORT}`);
});