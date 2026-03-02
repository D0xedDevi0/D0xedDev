import { Router } from 'express';
import { checkRateLimit } from '../middleware/rate-limit.js';

const router = Router();

// POST /api/scam-score — x402-gated token scam score via ML model server
router.post('/scam-score', async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }

  const tokenData = req.body;
  if (!tokenData || typeof tokenData !== 'object' || Object.keys(tokenData).length === 0) {
    return res.status(400).json({
      status: 'error',
      message: 'Request body must be a JSON object of token features. See docs/MULTI_AGENT.md for the full feature schema.',
    });
  }

  const mlServerUrl = process.env.ML_MODEL_SERVER_URL;
  if (!mlServerUrl) {
    return res.status(503).json({
      status: 'error',
      message: 'ML model server not configured. Set ML_MODEL_SERVER_URL in your .env and start the server with: python -m ml.server',
    });
  }

  try {
    const mlResponse = await fetch(`${mlServerUrl}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(tokenData),
      signal: AbortSignal.timeout(10_000),
    });

    if (!mlResponse.ok) {
      const errBody = await mlResponse.json().catch(() => ({}));
      return res.status(mlResponse.status).json({
        status: 'error',
        message: errBody.error ?? 'ML model server returned an error.',
      });
    }

    const result = await mlResponse.json();
    res.json({
      status: 'success',
      message: '🧠 Payment verified! Scam score unlocked.',
      data: {
        timestamp: new Date().toISOString(),
        ...result,
      },
    });
  } catch (err) {
    console.error('POST /api/scam-score error:', err.message);
    res.status(503).json({
      status: 'error',
      message: 'Could not reach ML model server. Ensure it is running: python -m ml.server',
    });
  }
});

export default router;
