/**
 * D0xedDev Custom x402 Facilitator
 * Implements the minimal /supported endpoint for x402 protocol
 * This will allow our x402 resource server to resolve payment schemes
 * without relying on the Coinbase CDP Facilitator.
 */

import express from 'express';

const app = express();
const PORT = process.env.X402_FACILITATOR_PORT || 4021;

app.use(express.json());

// --- /supported Endpoint ---
app.get('/supported', (req, res) => {
  console.log(`[Facilitator] Received GET /supported request`);
  res.json({
    kinds: [
      {
        x402Version: 2, // We support x402 v2
        network: 'eip155:8453', // Base Mainnet
        scheme: 'exact', // Exact amount payment scheme
      },
    ],
    extensions: [], // No extensions for now
  });
});

// --- Health Check ---
app.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

// --- Start Server ---
app.listen(PORT, '0.0.0.0', () => {
  console.log(`
══════════════════════════════════════════════
🚀 D0xedDev Custom x402 Facilitator LIVE on port ${PORT}
══════════════════════════════════════════════
✅ GET /supported
✅ GET /health
══════════════════════════════════════════════
  `);
});
