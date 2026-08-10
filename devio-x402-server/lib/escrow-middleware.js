/**
 * escrow-middleware.js
 *
 * Integration layer: wraps the existing @x402/express paymentMiddleware
 * to add escrow scheme support. Drop-in replacement for the app.use(x402PaymentMiddleware) line.
 *
 * Usage in index.js:
 *   import { x402PaymentMiddleware } from './middleware/x402-payment.js';
 *   import { createEscrowMiddleware } from './lib/escrow-middleware.js';
 *   // ... register free routes ...
 *   app.use(createEscrowMiddleware(x402PaymentMiddleware));
 *   // ... register paid routes ...
 */
import { buildEscrowAccept, validateEscrowPayload, settleEscrow, attestDelivery, signCommitment } from './escrow-scheme.js';
import { keccak256, toHex } from 'viem';
import { readFileSync } from 'node:fs';

// ─── Route → price mapping (atomic USDC units) ──────────────────────────────
const ESCROW_ROUTES = {
  '/api/agent-intel': 50000,       // $0.05
  '/api/social/generate': 50000,   // $0.05
  '/api/agents/invoke': 10000,     // $0.01
  '/api/trading/signals': 10000,   // $0.01
  '/api/scam-score': 10000,        // $0.01
  '/api/agents/analytics': 50000,  // $0.05
  '/api/collaborations': 10000,    // $0.01
};

// ─── Seller key (from env, passed to escrow-scheme) ─────────────────────────
function getSellerKey() {
  const key = process.env.ESCROW_SELLER_KEY || process.env.X402_SELLER_KEY;
  if (key) return key.startsWith('0x') ? key : `0x${key}`;
  // Fallback: read from agent wallet file (VPS persistent storage)
  const paths = ['/opt/data/.secrets/agent-wallet.key', '.secrets/agent-wallet.key'];
  for (const p of paths) {
    try {
      const raw = readFileSync(p, 'utf8').trim();
      if (raw) {
        console.log(`🔑 Escrow seller key loaded from file: ${p}`);
        return raw.startsWith('0x') ? raw : `0x${raw}`;
      }
    } catch {}
  }
  console.warn('⚠️  ESCROW_SELLER_KEY not set — escrow settlement will fail.');
  return null;
}

/**
 * Create the combined x402 middleware with escrow support.
 *
 * @param {Function} existingMiddleware — paymentMiddleware(...) from @x402/express
 * @returns {Function} Express middleware
 */
export function createEscrowMiddleware(existingMiddleware) {
  // Pre-build escrow accept entries (signed synchronously)
  const escrowAccepts = new Map();

  const sellerKey = getSellerKey();
  if (sellerKey && buildEscrowAccept) {
    for (const [route, amount] of Object.entries(ESCROW_ROUTES)) {
      try {
        const entry = buildEscrowAccept(route, amount);
        // If sellerKey is available, sign the commitment per-request
        // (sign once at startup — valid for the offer window defined in buildEscrowAccept)
        const sig = signCommitment(sellerKey, entry.offer.commitment);
        entry.offer.sellerSig = sig;
        escrowAccepts.set(route, entry);
        console.log(`🔐 Escrow enabled for ${route} (${amount} USDC)`);
      } catch (e) {
        console.warn(`⚠️  Escrow setup failed for ${route}:`, e.message);
      }
    }
  } else {
    console.warn('⚠️  Escrow not activated — seller key missing or escrow-scheme unavailable.');
  }

  return async function combinedMiddleware(req, res, next) {
    const paymentHeader = req.headers['x-payment'];
    const routeKey = req.route?.path || req.path;
    const escrowEntry = escrowAccepts.get(routeKey);

    // ── ESCROW PAYMENT ──────────────────────────────────────────────────────
    if (paymentHeader) {
      let payload;
      try {
        payload = JSON.parse(Buffer.from(paymentHeader, 'base64').toString('utf8'));
      } catch {
        // Not valid JSON — pass through to exact handler
        return existingMiddleware(req, res, next);
      }

      if (payload.scheme === 'escrow' && escrowEntry) {
        try {
          // Validate rules 1–13
          const { valid, issues } = await validateEscrowPayload(payload, escrowEntry);
          if (!valid) {
            console.warn('❌ Escrow validation failed:', JSON.stringify(issues));
            return res.status(400).json({ error: 'Escrow validation failed', issues });
          }

          // Settle on-chain — relay buyer's meta-tx + token auth
          if (!sellerKey) {
            return res.status(500).json({ error: 'Seller key not configured' });
          }
          const settlement = await settleEscrow(sellerKey, payload, escrowEntry);
          console.log(`✅ Escrow settled — offerId=${settlement.offerId}, tx=${settlement.txHash}`);

          // Generate fulfillment hash
          const fulfillmentHash = keccak256(toHex(`${routeKey}::${settlement.txHash}::${Date.now()}`));

          // Attach to request
          req.escrowSettled = { offerId: settlement.offerId, txHash: settlement.txHash, fulfillmentHash };

          // After handler completes, attest + return escrow headers
          const originalJson = res.json.bind(res);
          res.json = function (body) {
            if (req.escrowSettled) {
              const { offerId, fulfillmentHash } = req.escrowSettled;
              // Fire-and-forget attest (funds release to seller)
              attestDelivery(sellerKey, offerId, fulfillmentHash)
                .then(attestTx => console.log(`✅ Escrow attested — offerId=${offerId} tx=${attestTx}`))
                .catch(err => console.error(`❌ Attest failed for offerId=${offerId}:`, err.message));

              res.setHeader('X-PAYMENT-RESPONSE', JSON.stringify({
                scheme: 'escrow',
                network: escrowEntry.network,
                attestTxHash: req.escrowSettled.txHash,
                fulfillmentHash: req.escrowSettled.fulfillmentHash,
                nextActions: [
                  { id: 'status', endpoint: 'https://api.d0xeddev.com/x402/escrow/status' },
                ],
              }));
            }
            return originalJson(body);
          };

          return next();
        } catch (e) {
          console.error('Escrow payment error:', e);
          return res.status(500).json({ error: 'Escrow payment failed', detail: e.message });
        }
      }

      // Non-escrow payment — pass through to existing middleware
      return existingMiddleware(req, res, next);
    }

    // ── NO X-PAYMENT → inject escrow into 402 response ──────────────────────
    if (escrowEntry) {
      // Intercept the status setter to detect when 402 is about to be sent
      const originalStatus = res.status.bind(res);
      res.status = function (code) {
        if (code === 402) {
          // Intercept json() to inject escrow into accepts[]
          const origJson = res.json.bind(res);
          res.json = function (body) {
            if (body?.accepts) {
              const accepts = Array.isArray(body.accepts) ? [...body.accepts] : [];
              // Add escrow entry (clone to avoid mutation across requests)
              accepts.push({ ...escrowEntry });
              body = { ...body, accepts };
            }
            return origJson(body);
          };
          // Restore original json after this request
          setTimeout(() => { res.json = origJson; }, 0);
        }
        return originalStatus(code);
      };

      // Restore original status after the middleware chain completes
      const onFinish = () => {
        res.status = originalStatus;
      };
      res.once('finish', onFinish);
      res.once('close', onFinish);
    }

    // ── PASS THROUGH to existing middleware ──────────────────────────────────
    return existingMiddleware(req, res, next);
  };
}
