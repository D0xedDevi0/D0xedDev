/**
 * Multi-Agent Collaboration State Store
 *
 * Wraps Prisma calls for Task CRUD operations so the route handlers
 * stay thin and the collaboration logic is testable in isolation.
 */

import prisma from '../prisma.js';
import { createHandoffEntry, getNextStatus } from './schema.js';

/**
 * Create a new task and, if an agent was auto-routed, mark it assigned.
 *
 * @param {object} params
 * @param {string}      params.title
 * @param {string}      [params.description]
 * @param {string}      params.capabilityRequired
 * @param {string}      params.requesterWallet
 * @param {string|null} [params.assignedAgentId]
 * @returns {Promise<object>} - Created Task with assigned_agent included
 */
export async function createTask({
  title,
  description,
  capabilityRequired,
  requesterWallet,
  assignedAgentId,
}) {
  const initialEntry = createHandoffEntry({
    fromAgent: requesterWallet,
    toAgent: assignedAgentId ?? null,
    type: 'assign',
    payload: {
      note: assignedAgentId
        ? 'Auto-routed to agent on creation.'
        : 'Queued — no capable agent available right now.',
    },
  });

  return prisma.task.create({
    data: {
      title,
      description: description ?? null,
      capability_required: capabilityRequired,
      requester_wallet: requesterWallet,
      status: assignedAgentId ? 'assigned' : 'pending',
      assigned_agent_id: assignedAgentId ?? null,
      assigned_at: assignedAgentId ? new Date() : null,
      handoff_chain: [initialEntry],
    },
    include: { assigned_agent: true },
  });
}

/**
 * Apply a handoff update to an existing task.
 *
 * Appends a new entry to `handoff_chain`, advances the status,
 * and sets result/error/assigned_agent_id as appropriate.
 *
 * @param {string} taskId - UUID of the task
 * @param {object} params
 * @param {string} params.type      - Handoff type (assign/progress/handoff/complete/fail)
 * @param {string} params.agentId   - Agent making the update
 * @param {object} [params.payload] - Type-specific payload
 * @returns {Promise<object|null>}  - Updated Task, or null if not found
 */
export async function applyHandoff(taskId, { type, agentId, payload = {} }) {
  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) return null;

  const nextStatus = getNextStatus(type);

  const handoffEntry = createHandoffEntry({
    fromAgent: agentId,
    toAgent: type === 'handoff' ? payload.to_agent_id : null,
    type,
    payload,
  });

  const data = {
    status: nextStatus,
    handoff_chain: { push: handoffEntry },
  };

  if (type === 'complete') {
    data.result = payload.result;
    data.completed_at = new Date();
  }
  if (type === 'fail') {
    data.error = payload.error;
    data.completed_at = new Date();
  }
  if (type === 'handoff') {
    data.assigned_agent_id = payload.to_agent_id;
    data.assigned_at = new Date();
  }

  return prisma.task.update({
    where: { id: taskId },
    data,
    include: { assigned_agent: true },
  });
}
