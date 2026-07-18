/**
 * 🟦 NOT SO BASED — list + scan routes
 *
 * Public (free, before x402 gate):
 *   GET  /api/nukem-list      → verified "Not So Based" list (site render)
 *   GET  /api/nukem-scan      → risk assessment for a token/wallet/X handle
 *
 * Admin (wallet-signed via verifyAdmin):
 *   POST /api/nukem-list       → add / update an entry
 *   POST /api/nukem-verify/:id → mark verified
 *   POST /api/nukem-remove/:id → remove an entry
 */

import { Router } from 'express';
import { checkRateLimit } from '../middleware/rate-limit.js';
import { verifyAdmin } from '../middleware/admin-auth.js';
import { assessEntity } from '../lib/nukem-risk.js';
import { getPublicList, upsertEntry, setVerified, removeEntry } from '../lib/nukem-store.js';
import { recordHit, recordScan } from '../lib/nukem-telemetry.js';

const router = Router();

// ── Public: verified list ────────────────────────────────────────────────
router.get('/nukem-list', async (req, res) => {
  if (!checkRateLimit(req.ip, 30, 60000, res)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  try {
    const list = await getPublicList();
    res.json({ status: 'success', data: list });
    recordHit({ ip: req.ip, path: '/api/nukem-list', method: 'GET', status: 200 }).catch(() => {});
  } catch (err) {
    console.error('GET /api/nukem-list error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to load list.' });
  }
});

// ── Public: scan an entity ───────────────────────────────────────────────
router.get('/nukem-scan', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60000, res)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  const token = req.query.token ? String(req.query.token).trim() : null;
  const wallet = req.query.wallet ? String(req.query.wallet).trim() : null;
  const handle = req.query.handle ? String(req.query.handle).trim().replace(/^@/, '') : null;

  if (!token && !wallet && !handle) {
    return res.status(400).json({ status: 'error', message: 'Provide token, wallet, or handle query param.' });
  }
  try {
    const assessment = await assessEntity({ tokenAddress: token, walletAddress: wallet, xHandle: handle });
    res.json({ status: 'success', data: assessment });
    recordScan({
      ip: req.ip,
      query: token || wallet || handle,
      verdict: assessment.verdict,
      score: assessment.score,
    }).catch(() => {});
  } catch (err) {
    console.error('GET /api/nukem-scan error:', err.message);
    res.status(500).json({ status: 'error', message: 'Scan failed.' });
  }
});

// ── Admin: add / update entry ────────────────────────────────────────────
router.post('/nukem-list', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60000, res)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  const auth = verifyAdmin(req, res);
  if (!auth.valid) return;

  const { type, value, displayName, reason, evidence, addedBy, verified } = req.body || {};
  try {
    await upsertEntry({
      type,
      value,
      displayName,
      reason,
      evidence,
      addedBy: addedBy || 'admin',
      verified: verified ?? false,
    });
    res.json({ status: 'success', message: 'Entry saved.' });
  } catch (err) {
    res.status(400).json({ status: 'error', message: err.message });
  }
});

// ── Admin: verify entry ──────────────────────────────────────────────────
router.post('/nukem-verify/:id', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60000, res)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  const auth = verifyAdmin(req, res);
  if (!auth.valid) return;

  try {
    const entry = await setVerified(req.params.id, true);
    if (!entry) return res.status(404).json({ status: 'error', message: 'Entry not found.' });
    res.json({ status: 'success', message: 'Entry verified.', data: entry });
  } catch (err) {
    console.error('POST /api/nukem-verify error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to verify.' });
  }
});

// ── Admin: remove entry ──────────────────────────────────────────────────
router.post('/nukem-remove/:id', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60000, res)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  const auth = verifyAdmin(req, res);
  if (!auth.valid) return;

  try {
    const ok = await removeEntry(req.params.id);
    if (!ok) return res.status(404).json({ status: 'error', message: 'Entry not found.' });
    res.json({ status: 'success', message: 'Entry removed.' });
  } catch (err) {
    console.error('POST /api/nukem-remove error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to remove.' });
  }
});

export default router;
