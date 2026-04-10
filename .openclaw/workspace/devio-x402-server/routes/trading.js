import { Router } from 'express';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { readFile } from 'fs/promises';
import { checkRateLimit } from '../middleware/rate-limit.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const router = Router();

// GET /api/trading/stats — free summary (registered before x402 payment middleware)
router.get('/trading/stats', async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  try {
    const positionsPath = resolve(__dirname, '../../skills/trading-engine/data/positions.json');
    const raw = await readFile(positionsPath, 'utf-8');
    const data = JSON.parse(raw);
    res.json({
      status: 'success',
      data: {
        openPositionCount: (data.openPositions ?? []).length,
        stats: data.stats ?? { totalTrades: 0, winRate: 0, totalPnlEth: 0 },
      },
    });
  } catch {
    // Return zero stats if data file is not yet initialised
    res.json({
      status: 'success',
      data: {
        openPositionCount: 0,
        stats: { totalTrades: 0, winRate: 0, totalPnlEth: 0 },
      },
    });
  }
});

// GET /api/trading/positions — x402-gated
router.get('/trading/positions', async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  try {
    const positionsPath = resolve(__dirname, '../../skills/trading-engine/data/positions.json');
    const raw = await readFile(positionsPath, 'utf-8');
    const data = JSON.parse(raw);
    res.json({
      status: 'success',
      message: '📈 Payment verified! Trading positions unlocked.',
      data: {
        timestamp: new Date().toISOString(),
        openPositions: data.openPositions ?? [],
        closedPositions: data.closedPositions ?? [],
        stats: data.stats ?? {},
      },
    });
  } catch {
    res.status(500).json({ status: 'error', message: 'Failed to read positions data.' });
  }
});

// GET /api/trading/signals — x402-gated
router.get('/trading/signals', async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  try {
    const signalsPath = resolve(__dirname, '../../skills/trading-engine/data/signals-log.json');
    const raw = await readFile(signalsPath, 'utf-8');
    const data = JSON.parse(raw);
    const signals = (data.signals ?? []).slice(-10);
    res.json({
      status: 'success',
      message: '🔭 Payment verified! Recent scanner signals unlocked.',
      data: {
        timestamp: new Date().toISOString(),
        signals,
      },
    });
  } catch {
    res.status(500).json({ status: 'error', message: 'Failed to read signals data.' });
  }
});

export default router;
