/**
 * GET /api/flywheel/stats
 *
 * Free (no x402 gate) endpoint that returns on-chain deflationary flywheel
 * statistics.  Returns a "not deployed" stub when DEVIO_FLYWHEEL_ADDRESS is
 * not configured so the frontend can show a "Coming Soon" placeholder.
 */

import { Router } from 'express';
import { ethers } from 'ethers';
import { checkRateLimit } from '../middleware/rate-limit.js';
import { getFlywheelStats } from '../lib/flywheel-client.js';

const router = Router();

// Simple in-memory cache (30 s) to avoid hammering the RPC on every page load.
let statsCache = null;
let statsCacheTs = 0;
const CACHE_TTL = 30_000;

// GET /api/flywheel/stats
router.get('/flywheel/stats', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60_000)) {
    return res.status(429).json({ error: 'Too many requests.' });
  }

  // Return cached response if still fresh
  if (statsCache && Date.now() - statsCacheTs < CACHE_TTL) {
    return res.json(statsCache);
  }

  try {
    // flywheel-client returns raw bigints (or null when not deployed/configured) —
    // format for JSON and keep the frontend's "Coming Soon" contract.
    const raw = await getFlywheelStats();
    const stats = raw
      ? {
          deployed: true,
          contractAddress: process.env.DEVIO_FLYWHEEL_ADDRESS,
          totalUsdcProcessed: ethers.formatUnits(raw.totalUsdcProcessed, 6),
          totalDevioBurned: ethers.formatEther(raw.totalDevioBurned),
          burnCount: Number(raw.burnCount),
          burnPercentageBps: Number(raw.burnPercentageBps),
          lastBurnTimestamp: Number(raw.lastBurnTimestamp),
        }
      : { deployed: false, message: 'Flywheel contract not yet deployed' };
    statsCache = stats;
    statsCacheTs = Date.now();
    res.json(stats);
  } catch (err) {
    console.error('GET /api/flywheel/stats error:', err.message);
    res.status(500).json({ deployed: false, message: 'Failed to fetch flywheel stats.' });
  }
});

export default router;
