import { Router } from 'express';
import { verifyMessage } from 'ethers';
import prisma from '../lib/prisma.js';
import { checkRateLimit } from '../middleware/rate-limit.js';
import { validateEthAddress } from '../lib/security-utils.js';

const router = Router();

const MESSAGE_RATE_LIMIT = 30;
const MESSAGE_RATE_WINDOW = 60000;
const MAX_CONTENT_LENGTH = 1000;

/** Strip HTML tags from a string to prevent XSS. */
function stripHtml(str) {
  return str.replace(/<[^>]*>/g, '').trim();
}

// GET /api/agents/:id/messages/count — free; returns { total, unread }
router.get('/agents/:id/messages/count', async (req, res) => {
  try {
    const agent = await prisma.agent.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!agent) {
      return res.status(404).json({ status: 'error', message: 'Agent not found.' });
    }
    const [total, unread] = await Promise.all([
      prisma.message.count({ where: { recipient_id: req.params.id } }),
      prisma.message.count({ where: { recipient_id: req.params.id, read: false } }),
    ]);
    res.json({ status: 'success', data: { total, unread } });
  } catch (err) {
    console.error('GET /api/agents/:id/messages/count error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch message count.' });
  }
});

// POST /api/agents/:id/messages — send a message to an agent (wallet-sig required)
router.post('/agents/:id/messages', async (req, res) => {
  if (!checkRateLimit(req.ip, MESSAGE_RATE_LIMIT, MESSAGE_RATE_WINDOW)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests. Try again in a minute.' });
  }
  try {
    const { signature, timestamp, content, sender_wallet } = req.body;

    if (!signature || typeof signature !== 'string') {
      return res.status(401).json({ status: 'error', message: '"signature" is required.' });
    }
    if (!timestamp || typeof timestamp !== 'number') {
      return res.status(401).json({ status: 'error', message: '"timestamp" must be a number.' });
    }
    if (!content || typeof content !== 'string' || content.trim().length === 0) {
      return res.status(400).json({ status: 'error', message: '"content" is required.' });
    }
    if (content.length > MAX_CONTENT_LENGTH) {
      return res.status(400).json({ status: 'error', message: `Message content must be at most ${MAX_CONTENT_LENGTH} characters.` });
    }
    if (!sender_wallet || !validateEthAddress(sender_wallet)) {
      return res.status(400).json({ status: 'error', message: '"sender_wallet" must be a valid Ethereum address.' });
    }

    // Freshness check: ±5-minute window
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestamp) > 300) {
      return res.status(401).json({
        status: 'error',
        message: 'Timestamp out of allowed window (±5 min). Ensure your system clock is synced.',
      });
    }

    // Verify signature: canonical message `devio:message:send:<agentId>:<timestamp>`
    const expectedMessage = `devio:message:send:${req.params.id}:${timestamp}`;
    let recoveredAddress;
    try {
      recoveredAddress = verifyMessage(expectedMessage, signature);
    } catch {
      return res.status(401).json({ status: 'error', message: 'Invalid signature.' });
    }
    if (recoveredAddress.toLowerCase() !== sender_wallet.trim().toLowerCase()) {
      return res.status(403).json({ status: 'error', message: 'Signature does not match sender_wallet.' });
    }

    // Verify recipient agent exists
    const agent = await prisma.agent.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!agent) {
      return res.status(404).json({ status: 'error', message: 'Agent not found.' });
    }

    const sanitizedContent = stripHtml(content);

    const message = await prisma.message.create({
      data: {
        sender_wallet: sender_wallet.trim(),
        recipient_id: req.params.id,
        content: sanitizedContent,
      },
    });

    res.status(201).json({ status: 'success', data: message });
  } catch (err) {
    console.error('POST /api/agents/:id/messages error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to send message.' });
  }
});

// GET /api/agents/:id/messages — get messages for an agent (wallet-sig, owner only)
// Query params: sig, ts, page, limit, unread
router.get('/agents/:id/messages', async (req, res) => {
  if (!checkRateLimit(req.ip, MESSAGE_RATE_LIMIT, MESSAGE_RATE_WINDOW)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests. Try again in a minute.' });
  }
  try {
    const { sig, ts, page = '1', limit = '20', unread } = req.query;

    if (!sig || typeof sig !== 'string') {
      return res.status(401).json({ status: 'error', message: '"sig" query param is required.' });
    }
    const timestamp = parseInt(ts, 10);
    if (!ts || isNaN(timestamp)) {
      return res.status(401).json({ status: 'error', message: '"ts" query param must be a number.' });
    }

    // Freshness check: ±5-minute window
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestamp) > 300) {
      return res.status(401).json({
        status: 'error',
        message: 'Timestamp out of allowed window (±5 min). Ensure your system clock is synced.',
      });
    }

    // Fetch agent to get its wallet
    const agent = await prisma.agent.findUnique({ where: { id: req.params.id }, select: { id: true, wallet: true } });
    if (!agent) {
      return res.status(404).json({ status: 'error', message: 'Agent not found.' });
    }

    // Verify signature: canonical message `devio:message:read:<agentId>:<timestamp>`
    const expectedMessage = `devio:message:read:${req.params.id}:${timestamp}`;
    let recoveredAddress;
    try {
      recoveredAddress = verifyMessage(expectedMessage, sig);
    } catch {
      return res.status(401).json({ status: 'error', message: 'Invalid signature.' });
    }
    if (recoveredAddress.toLowerCase() !== agent.wallet.toLowerCase()) {
      return res.status(403).json({ status: 'error', message: 'Only the agent wallet owner can read messages.' });
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const where = { recipient_id: req.params.id };
    if (unread === 'true') {
      where.read = false;
    }

    const [messages, total] = await Promise.all([
      prisma.message.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip,
        take: limitNum,
      }),
      prisma.message.count({ where }),
    ]);

    res.json({
      status: 'success',
      data: {
        messages,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          pages: Math.ceil(total / limitNum),
        },
      },
    });
  } catch (err) {
    console.error('GET /api/agents/:id/messages error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch messages.' });
  }
});

// PATCH /api/messages/:id/read — mark a message as read (wallet-sig, recipient agent owner only)
router.patch('/messages/:id/read', async (req, res) => {
  if (!checkRateLimit(req.ip, MESSAGE_RATE_LIMIT, MESSAGE_RATE_WINDOW)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests. Try again in a minute.' });
  }
  try {
    const { signature, timestamp } = req.body;

    if (!signature || typeof signature !== 'string') {
      return res.status(401).json({ status: 'error', message: '"signature" is required.' });
    }
    if (!timestamp || typeof timestamp !== 'number') {
      return res.status(401).json({ status: 'error', message: '"timestamp" must be a number.' });
    }

    // Freshness check: ±5-minute window
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestamp) > 300) {
      return res.status(401).json({
        status: 'error',
        message: 'Timestamp out of allowed window (±5 min). Ensure your system clock is synced.',
      });
    }

    // Fetch message + recipient agent wallet
    const message = await prisma.message.findUnique({
      where: { id: req.params.id },
      include: { recipient: { select: { wallet: true } } },
    });
    if (!message) {
      return res.status(404).json({ status: 'error', message: 'Message not found.' });
    }

    // Verify signature: canonical message `devio:message:markread:<messageId>:<timestamp>`
    const expectedMessage = `devio:message:markread:${req.params.id}:${timestamp}`;
    let recoveredAddress;
    try {
      recoveredAddress = verifyMessage(expectedMessage, signature);
    } catch {
      return res.status(401).json({ status: 'error', message: 'Invalid signature.' });
    }
    if (recoveredAddress.toLowerCase() !== message.recipient.wallet.toLowerCase()) {
      return res.status(403).json({ status: 'error', message: 'Only the recipient agent wallet owner can mark messages as read.' });
    }

    const updated = await prisma.message.update({
      where: { id: req.params.id },
      data: { read: true },
    });

    res.json({ status: 'success', data: updated });
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(404).json({ status: 'error', message: 'Message not found.' });
    }
    console.error('PATCH /api/messages/:id/read error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to mark message as read.' });
  }
});

export default router;
