import { Router } from 'express';
import { verifyMessage } from 'ethers';
import prisma from '../lib/prisma.js';
import { checkRateLimit } from '../middleware/rate-limit.js';
import { routeTask } from '../lib/multi-agent/router.js';
import { validateHandoffRequest } from '../lib/multi-agent/schema.js';
import { createTask, applyHandoff } from '../lib/multi-agent/state-store.js';
import { notifyAgent } from '../lib/multi-agent/webhook.js';

const router = Router();

// GET /api/tasks/count — free task count summary (registered before payment middleware)
router.get('/tasks/count', async (_req, res) => {
  try {
    const [pending, assigned, in_progress, completed, failed] = await Promise.all([
      prisma.task.count({ where: { status: 'pending' } }),
      prisma.task.count({ where: { status: 'assigned' } }),
      prisma.task.count({ where: { status: 'in_progress' } }),
      prisma.task.count({ where: { status: 'completed' } }),
      prisma.task.count({ where: { status: 'failed' } }),
    ]);
    res.json({
      status: 'success',
      data: {
        pending,
        assigned,
        in_progress,
        completed,
        failed,
        total: pending + assigned + in_progress + completed + failed,
      },
    });
  } catch (err) {
    console.error('GET /api/tasks/count error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch task counts.' });
  }
});

// POST /api/tasks — submit a task; auto-routes to the most capable available agent
router.post('/tasks', async (req, res) => {
  try {
    const { title, description, capability_required, requester_wallet } = req.body;
    if (!title || typeof title !== 'string' || title.trim() === '') {
      return res.status(400).json({ status: 'error', message: '"title" is required.' });
    }
    if (!capability_required || typeof capability_required !== 'string' || capability_required.trim() === '') {
      return res.status(400).json({ status: 'error', message: '"capability_required" is required.' });
    }
    if (!requester_wallet || typeof requester_wallet !== 'string' || requester_wallet.trim() === '') {
      return res.status(400).json({ status: 'error', message: '"requester_wallet" is required.' });
    }

    // Auto-route to the best available agent
    const agent = await routeTask(capability_required.trim());

    const task = await createTask({
      title: title.trim(),
      description: description ?? null,
      capabilityRequired: capability_required.trim(),
      requesterWallet: requester_wallet.trim(),
      assignedAgentId: agent ? agent.id : null,
    });

    const message = agent
      ? `✅ Task created and auto-routed to agent "${agent.name}".`
      : '⏳ Task queued — no capable agent available right now. It will be assigned when one registers.';

    // Notify the assigned agent via webhook (fire-and-forget)
    if (agent && task.assigned_agent) {
      notifyAgent(task.assigned_agent, task, 'task_assigned').catch(() => {});
    }

    res.status(201).json({ status: 'success', message, data: task });
  } catch (err) {
    console.error('POST /api/tasks error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to create task.' });
  }
});

// GET /api/tasks — x402-gated list of all tasks with optional filters and pagination
router.get('/tasks', async (req, res) => {
  try {
    const { status, capability, agent_id } = req.query;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 50));
    const skip = (page - 1) * limit;

    const where = {};
    const validStatuses = ['pending', 'assigned', 'in_progress', 'completed', 'failed'];
    if (status) {
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ status: 'error', message: `Invalid status. Must be one of: ${validStatuses.join(', ')}.` });
      }
      where.status = status;
    }
    if (capability) where.capability_required = capability;
    if (agent_id) where.assigned_agent_id = agent_id;

    const [tasks, total] = await Promise.all([
      prisma.task.findMany({
        where,
        include: { assigned_agent: true },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.task.count({ where }),
    ]);

    res.json({
      status: 'success',
      data: tasks,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.error('GET /api/tasks error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch tasks.' });
  }
});

// GET /api/tasks/:id — x402-gated full task detail with handoff chain
router.get('/tasks/:id', async (req, res) => {
  try {
    const task = await prisma.task.findUnique({
      where: { id: req.params.id },
      include: { assigned_agent: true },
    });
    if (!task) {
      return res.status(404).json({ status: 'error', message: 'Task not found.' });
    }
    res.json({
      status: 'success',
      message: '🎉 Payment verified! Full task detail & handoff chain unlocked.',
      data: task,
    });
  } catch (err) {
    console.error('GET /api/tasks/:id error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch task.' });
  }
});

// PATCH /api/tasks/:id/handoff — agent reports progress, completes, fails, or hands off
// Requires a wallet signature from the assigned agent to prevent unauthorised updates.
//
// The agent must sign the canonical message:
//   `devio:handoff:<taskId>:<timestampSec>`
// and include the resulting hex signature + the Unix timestamp in the request body.
router.patch('/tasks/:id/handoff', async (req, res) => {
  if (!checkRateLimit(req.ip, 30, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  try {
    const { valid, errors } = validateHandoffRequest(req.body);
    if (!valid) {
      return res.status(400).json({ status: 'error', message: errors.join(' ') });
    }

    const { type, agent_id, payload, signature, timestamp } = req.body;

    // Freshness check: reject timestamps outside a ±5-minute window to block replay attacks
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestamp) > 300) {
      return res.status(401).json({
        status: 'error',
        message: 'Timestamp out of allowed window (±5 min). Ensure your system clock is synced.',
      });
    }

    // Fetch the task to verify the assigned agent
    const taskCheck = await prisma.task.findUnique({
      where: { id: req.params.id },
      include: { assigned_agent: true },
    });
    if (!taskCheck) {
      return res.status(404).json({ status: 'error', message: 'Task not found.' });
    }
    if (!taskCheck.assigned_agent) {
      return res.status(403).json({
        status: 'error',
        message: 'Task has no assigned agent. Cannot apply handoff.',
      });
    }

    // Verify ECDSA signature: recover the signer and compare to assigned agent's wallet
    const expectedMessage = `devio:handoff:${req.params.id}:${timestamp}`;
    let recoveredAddress;
    try {
      recoveredAddress = verifyMessage(expectedMessage, signature);
    } catch {
      return res.status(401).json({ status: 'error', message: 'Invalid signature.' });
    }
    if (recoveredAddress.toLowerCase() !== taskCheck.assigned_agent.wallet.toLowerCase()) {
      return res.status(403).json({
        status: 'error',
        message: 'Signature does not match the assigned agent wallet.',
      });
    }

    // If it's a handoff, verify the target agent exists
    if (type === 'handoff') {
      const targetAgent = await prisma.agent.findUnique({ where: { id: payload.to_agent_id } });
      if (!targetAgent) {
        return res.status(404).json({ status: 'error', message: 'Target agent for handoff not found.' });
      }
    }

    const task = await applyHandoff(req.params.id, { type, agentId: agent_id, payload: payload ?? {} });
    if (!task) {
      return res.status(404).json({ status: 'error', message: 'Task not found.' });
    }

    // Notify the newly assigned agent when a handoff occurs (fire-and-forget)
    if (type === 'handoff' && task.assigned_agent) {
      notifyAgent(task.assigned_agent, task, 'task_handoff').catch(() => {});
    }

    res.json({ status: 'success', data: task });
  } catch (err) {
    console.error('PATCH /api/tasks/:id/handoff error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to apply handoff.' });
  }
});

export default router;
