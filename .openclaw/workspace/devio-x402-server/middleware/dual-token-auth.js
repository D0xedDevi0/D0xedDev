import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.PAYMENT_JWT_SECRET || 'devio-x402-secret-2026';

export function dualTokenAuth(req, res, next) {
  // Look for proof in header or query params
  const proofToken = req.headers['x-payment-proof'] || req.query.proof;
  
  if (!proofToken) {
    return next();
  }

  try {
    // We expect the proof to be a JWT string now
    const decoded = jwt.verify(proofToken, JWT_SECRET);

    // Check endpoint match. The x402 paths usually look like /api/trading/positions.
    // If the proof says /api/trading/positions, it's an exact match.
    // If the proof says /api/agents/:id and req.path is /api/agents/123, we should allow it.
    // Let's do a basic prefix check or exact match to be safe.
    let isMatch = false;
    if (decoded.endpoint === req.path) {
      isMatch = true;
    } else if (decoded.endpoint.includes('/:')) {
      // Very basic param path match, e.g. /api/agents/:id matches /api/agents/123
      const basePattern = decoded.endpoint.split('/:')[0];
      if (req.path.startsWith(basePattern + '/')) {
        isMatch = true;
      }
    }

    if (!isMatch) {
      return res.status(403).json({ status: 'error', message: `Proof is valid for ${decoded.endpoint}, not ${req.path}` });
    }

    // Proof is valid and matches endpoint. Flag the request to bypass x402 middleware.
    req.x402Bypass = true;
    req.x402Wallet = decoded.wallet;
    req.x402Token = decoded.token;
    
    // Set headers so downstream can log it if needed
    req.headers['x-payment-sender'] = decoded.wallet;
    
    console.log(`[Dual-Token] ✅ Bypassing x402 for ${req.path} via valid ${decoded.token} proof from ${decoded.wallet}`);
    next();
  } catch (err) {
    console.warn(`[Dual-Token] ⚠️ Invalid payment proof: ${err.message}`);
    return res.status(401).json({ status: 'error', message: 'Invalid or expired payment proof. Please submit a new payment.' });
  }
}
