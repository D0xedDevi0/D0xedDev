import { Router } from 'express';
import { networkConfig } from '../config.js';
import { successResponse } from '../utils/response.js';

const router = Router();

// GET /api/hub-data — x402-gated
router.get('/hub-data', (_req, res) => {
  res.json(successResponse({
    message: '🎉 Payment verified! Welcome to D0xedDev Agent Hub.',
    data: {
      timestamp: new Date().toISOString(),
      hubStatus: 'operational',
      network: networkConfig.name,
      activeAgents: 0,
      trendingTokens: [],
      version: '1.0.0',
    },
  }));
});

// GET /api/agent-intel — x402-gated
router.get('/agent-intel', (_req, res) => {
  res.json(successResponse({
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
          'liquidity_amount', 'honeypot_simulation', 'upgradeable_proxy',
        ],
      },
    },
  }));
});

export default router;
