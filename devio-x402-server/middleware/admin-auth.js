import { verifyMessage } from 'ethers';
import { ADMIN_WALLET } from '../config.js';

// Helper: verify admin wallet ECDSA signature for GET (query params) or POST (body).
// Returns { valid: true } on success, sends 401/403 and returns { valid: false } on failure.
export function verifyAdmin(req, res) {
  const isGet = req.method === 'GET';
  const signature = isGet ? req.query.sig : req.body.signature;
  const timestamp = isGet ? Number(req.query.ts) : req.body.timestamp;

  if (!signature || typeof signature !== 'string') {
    res.status(401).json({ status: 'error', message: isGet ? '"sig" query param is required.' : '"signature" is required.' });
    return { valid: false };
  }
  if (!timestamp || isNaN(timestamp)) {
    res.status(401).json({ status: 'error', message: isGet ? '"ts" query param is required.' : '"timestamp" is required.' });
    return { valid: false };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - timestamp) > 300) {
    res.status(401).json({ status: 'error', message: 'Timestamp out of allowed window (±5 min).' });
    return { valid: false };
  }

  const message = `devio:admin:${req.path}:${timestamp}`;
  let recovered;
  try {
    recovered = verifyMessage(message, signature);
  } catch {
    res.status(401).json({ status: 'error', message: 'Invalid signature.' });
    return { valid: false };
  }

  if (recovered.toLowerCase() !== ADMIN_WALLET.toLowerCase()) {
    res.status(403).json({ status: 'error', message: 'Signature does not match admin wallet.' });
    return { valid: false };
  }

  return { valid: true };
}
