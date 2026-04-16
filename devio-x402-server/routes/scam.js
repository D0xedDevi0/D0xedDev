import { Router } from 'express';
import { checkRateLimit } from '../middleware/rate-limit.js';

const router = Router();

/** Base delay (ms) for exponential backoff on ML server retries. */
const RETRY_BASE_DELAY_MS = 500;

/**
 * Fetch from ML server with exponential retry (3 attempts).
 * Gracefully degrades to a neutral score when the server is unreachable.
 */
async function fetchMlWithRetry(url, body, maxAttempts = 3) {
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const mlResponse = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });

      if (!mlResponse.ok) {
        const errBody = await mlResponse.json().catch(() => ({}));
        const e = new Error(errBody.error ?? `ML server HTTP ${mlResponse.status}`);
        e.status = mlResponse.status;
        throw e;
      }

      return await mlResponse.json();
    } catch (err) {
      lastErr = err;
      // Don't retry on client errors (400-level)
      if (err.status && err.status >= 400 && err.status < 500) throw err;
      if (attempt < maxAttempts) {
        const backoffMs = RETRY_BASE_DELAY_MS * Math.pow(2, attempt - 1);
        await new Promise((r) => setTimeout(r, backoffMs));
      }
    }
  }
  throw lastErr;
}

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
    const result = await fetchMlWithRetry(`${mlServerUrl}/predict`, tokenData);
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

    // Propagate ML server client errors (4xx) back to the caller — these
    // indicate bad input, not server unavailability.
    if (err.status && err.status >= 400 && err.status < 500) {
      return res.status(err.status).json({
        status: 'error',
        message: err.message || 'ML model server rejected the request.',
      });
    }

    // Graceful degradation — return neutral score when ML server is down
    // so consumers can still function (with a clear warning)
    res.json({
      status: 'success',
      message: '⚠️ ML model server unreachable — returning degraded neutral score.',
      data: {
        timestamp: new Date().toISOString(),
        scam_score: 0.5,
        verdict: 'UNKNOWN',
        model: 'degraded_fallback',
        degraded: true,
        reason: 'ML model server did not respond after 3 attempts.',
      },
    });
  }
});

export default router;
