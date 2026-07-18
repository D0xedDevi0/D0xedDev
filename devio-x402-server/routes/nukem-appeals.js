/**
 * 🟦 NOT SO BASED — appeals + community report routes
 *
 * Public (free, before x402 gate):
 *   POST /api/nukem-appeal   → submit an appeal against a listing
 *   POST /api/nukem-report   → report a new Not So Based actor (community intel)
 *
 * Admin (verifyAdmin):
 *   GET  /api/nukem-submissions            → list appeals+reports (optional ?kind / ?status)
 *   GET  /api/nukem-submissions/:id        → get one
 *   POST /api/nukem-submissions/:id/status → set review status (pending/reviewing/upheld/overturned/dismissed/resolved)
 */

import { Router } from 'express';
import { checkRateLimit } from '../middleware/rate-limit.js';
import { verifyAdmin } from '../middleware/admin-auth.js';
import { addSubmission, listSubmissions, getSubmission, setStatus } from '../lib/nukem-appeals.js';

const router = Router();

// ── Public: submit an appeal ──────────────────────────────────────────────
router.post('/nukem-appeal', async (req, res) => {
  if (!checkRateLimit(req.ip, 10, 60000, res)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  try {
    const { entryId, targetValue, contact, message } = req.body || {};
    const entry = await addSubmission({ kind: 'appeal', entryId, targetValue, contact, message });
    res.status(201).json({
      status: 'success',
      message: 'Appeal received. The D0xedDev admin lane will review it.',
      data: { id: entry.id, status: entry.status },
    });
  } catch (err) {
    res.status(400).json({ status: 'error', message: err.message });
  }
});

// ── Public: submit a community report ────────────────────────────────────
router.post('/nukem-report', async (req, res) => {
  if (!checkRateLimit(req.ip, 10, 60000, res)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  try {
    const { targetType, targetValue, displayName, reason, evidence, reportedBy } = req.body || {};
    const entry = await addSubmission({
      kind: 'report',
      targetType,
      targetValue,
      displayName,
      reason,
      evidence,
      reportedBy,
    });
    res.status(201).json({
      status: 'success',
      message: 'Report received. The D0xedDev admin lane will review it for moderator action.',
      data: { id: entry.id, status: entry.status },
    });
  } catch (err) {
    res.status(400).json({ status: 'error', message: err.message });
  }
});

// ── Admin: list submissions ──────────────────────────────────────────────
router.get('/nukem-submissions', async (req, res) => {
  const auth = verifyAdmin(req, res);
  if (!auth.valid) return;
  try {
    const { kind, status } = req.query;
    const list = await listSubmissions({
      kind: kind ? String(kind) : undefined,
      status: status ? String(status) : undefined,
    });
    res.json({ status: 'success', count: list.length, data: list });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Failed to load submissions.' });
  }
});

// ── Admin: get one submission ────────────────────────────────────────────
router.get('/nukem-submissions/:id', async (req, res) => {
  const auth = verifyAdmin(req, res);
  if (!auth.valid) return;
  try {
    const entry = await getSubmission(req.params.id);
    if (!entry) return res.status(404).json({ status: 'error', message: 'Not found.' });
    res.json({ status: 'success', data: entry });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Failed to load submission.' });
  }
});

// ── Admin: set status ────────────────────────────────────────────────────
router.post('/nukem-submissions/:id/status', async (req, res) => {
  const auth = verifyAdmin(req, res);
  if (!auth.valid) return;
  try {
    const { status, note } = req.body || {};
    const entry = await setStatus(req.params.id, status, note);
    if (!entry) return res.status(404).json({ status: 'error', message: 'Not found.' });
    res.json({ status: 'success', message: 'Status updated.', data: entry });
  } catch (err) {
    res.status(400).json({ status: 'error', message: err.message });
  }
});

export default router;
