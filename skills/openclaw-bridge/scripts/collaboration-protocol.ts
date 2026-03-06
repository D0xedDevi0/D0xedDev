import prisma from '../../../devio-x402-server/lib/prisma.js';
import type { AgentCardV1, TaskProposal } from './agent-card-server.js';

/** Agent-to-agent collaboration request payload. */
export interface CollaborationRequest {
  fromAgent: string;
  toAgent: string;
  taskType: string;
  payload: Record<string, unknown>;
  signature: string;
  timestamp: number;
}

/** Response returned after processing a collaboration request. */
export interface CollaborationResponse {
  accepted: boolean;
  taskId: string;
  estimatedCostUsdc: number;
  result?: unknown;
  error?: string;
}

export interface Collaboration {
  id: string;
  from_agent: string;
  to_agent: string;
  task_type: string;
  task_description: string | null;
  task_bounty_usdc: number;
  task_payload: Record<string, unknown> | null;
  agent_card: Record<string, unknown> | null;
  status: 'pending' | 'active' | 'completed' | 'rejected';
  rejection_reason: string | null;
  created_at: Date;
  updated_at: Date;
}

/** Legacy response shape used by the JSON store helpers. */
export interface CollaborationStoreResponse {
  collaborationId: string;
  status: 'pending';
  message: string;
}

/**
 * Validate an incoming collaboration request.
 * Checks that all required fields are present and the timestamp is recent (±5 min).
 * NOTE: Full ECDSA signature verification requires a wallet library and is left to the
 * caller once the signing key infrastructure is in place.
 */
export function validateCollaborationRequest(
  req: unknown,
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!req || typeof req !== 'object') {
    return { valid: false, errors: ['Collaboration request must be a JSON object.'] };
  }

  const r = req as Record<string, unknown>;

  if (typeof r.fromAgent !== 'string' || r.fromAgent.trim() === '') {
    errors.push('"fromAgent" is required.');
  }
  if (typeof r.toAgent !== 'string' || r.toAgent.trim() === '') {
    errors.push('"toAgent" is required.');
  }
  if (typeof r.taskType !== 'string' || r.taskType.trim() === '') {
    errors.push('"taskType" is required.');
  }
  if (!r.payload || typeof r.payload !== 'object') {
    errors.push('"payload" must be an object.');
  }
  if (typeof r.signature !== 'string' || r.signature.trim() === '') {
    errors.push('"signature" is required.');
  }
  if (typeof r.timestamp !== 'number') {
    errors.push('"timestamp" must be a Unix epoch number.');
  } else {
    const nowSeconds = Date.now() / 1000;
    if (r.timestamp > nowSeconds + 10) {
      errors.push('"timestamp" must not be in the future.');
    } else if (nowSeconds - r.timestamp > 300) {
      errors.push('"timestamp" is too old (max 5 min).');
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Create a collaboration response for the given task.
 * The `result` field carries the task output.
 */
export function createCollaborationResponse(
  taskId: string,
  result: unknown,
  estimatedCostUsdc = 0.005,
): CollaborationResponse {
  return {
    accepted: true,
    taskId,
    estimatedCostUsdc,
    result,
  };
}

/**
 * Propose a collaboration task from one agent to another.
 * Stores the proposal in PostgreSQL via Prisma and returns a collaboration ID.
 */
export async function proposeCollaboration(
  fromAgent: string,
  toAgent: string,
  task: TaskProposal,
  agentCard: AgentCardV1,
): Promise<CollaborationStoreResponse> {
  const collaboration = await prisma.collaboration.create({
    data: {
      from_agent: fromAgent,
      to_agent: toAgent,
      task_type: task.type ?? 'unknown',
      task_description: task.description ?? null,
      task_bounty_usdc: task.bounty_usdc ?? 0.01,
      task_payload: task.payload ? (task.payload as Record<string, unknown>) : undefined,
      agent_card: agentCard as unknown as Record<string, unknown>,
      status: 'pending',
    },
  });
  return {
    collaborationId: collaboration.id,
    status: 'pending',
    message: `Collaboration proposal received. ID: ${collaboration.id}`,
  };
}

/**
 * Accept a pending collaboration, moving it to the active status.
 */
export async function acceptCollaboration(
  collaborationId: string,
  _agentWallet: string,
): Promise<void> {
  const collab = await prisma.collaboration.findUnique({ where: { id: collaborationId } });
  if (!collab || collab.status !== 'pending') {
    throw new Error(`Collaboration ${collaborationId} not found in pending.`);
  }
  await prisma.collaboration.update({
    where: { id: collaborationId },
    data: { status: 'active' },
  });
}

/**
 * Reject a pending collaboration with a reason.
 */
export async function rejectCollaboration(
  collaborationId: string,
  reason: string,
): Promise<void> {
  const collab = await prisma.collaboration.findUnique({ where: { id: collaborationId } });
  if (!collab || collab.status !== 'pending') {
    throw new Error(`Collaboration ${collaborationId} not found in pending.`);
  }
  await prisma.collaboration.update({
    where: { id: collaborationId },
    data: { status: 'rejected', rejection_reason: reason },
  });
}

/**
 * List all pending collaborations for a given agent ID or handle.
 */
export async function listPendingCollaborations(
  agentId: string,
): Promise<Collaboration[]> {
  const rows = await prisma.collaboration.findMany({
    where: {
      status: 'pending',
      OR: [{ from_agent: agentId }, { to_agent: agentId }],
    },
  });
  return rows as unknown as Collaboration[];
}
