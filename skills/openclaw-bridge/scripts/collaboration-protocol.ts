import { readFile, writeFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';
import type { AgentCardV1, TaskProposal } from './agent-card-server.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const COLLABORATIONS_PATH = resolve(
  __dirname,
  '../data/collaborations.json',
);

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
  fromAgent: string;
  toAgent: string;
  task: TaskProposal;
  agentCard: AgentCardV1;
  status: 'pending' | 'active' | 'completed' | 'rejected';
  createdAt: string;
  updatedAt: string;
  rejectionReason?: string;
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
 * TODO: Sign the response with AGENT_SIGNING_KEY once key infrastructure is in place.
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

interface CollaborationsStore {
  pending: Collaboration[];
  active: Collaboration[];
  completed: Collaboration[];
  rejected: Collaboration[];
}

async function readStore(): Promise<CollaborationsStore> {
  const raw = await readFile(COLLABORATIONS_PATH, 'utf-8');
  return JSON.parse(raw) as CollaborationsStore;
}

async function writeStore(store: CollaborationsStore): Promise<void> {
  await writeFile(COLLABORATIONS_PATH, JSON.stringify(store, null, 2), 'utf-8');
}

/**
 * Propose a collaboration task from one agent to another.
 * Stores the proposal in the local JSON store and returns a collaboration ID.
 */
export async function proposeCollaboration(
  fromAgent: string,
  toAgent: string,
  task: TaskProposal,
  agentCard: AgentCardV1,
): Promise<CollaborationStoreResponse> {
  const store = await readStore();
  const now = new Date().toISOString();
  const collaboration: Collaboration = {
    id: randomUUID(),
    fromAgent,
    toAgent,
    task,
    agentCard,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };
  store.pending.push(collaboration);
  await writeStore(store);
  return {
    collaborationId: collaboration.id,
    status: 'pending',
    message: `Collaboration proposal received. ID: ${collaboration.id}`,
  };
}

/**
 * Accept a pending collaboration, moving it to the active list.
 */
export async function acceptCollaboration(
  collaborationId: string,
  agentWallet: string,
): Promise<void> {
  const store = await readStore();
  const idx = store.pending.findIndex((c) => c.id === collaborationId);
  if (idx === -1) {
    throw new Error(`Collaboration ${collaborationId} not found in pending.`);
  }
  const [collab] = store.pending.splice(idx, 1);
  collab.status = 'active';
  collab.updatedAt = new Date().toISOString();
  // Record which wallet accepted (stored as a note in the task payload)
  collab.task.payload = { ...collab.task.payload, acceptedBy: agentWallet };
  store.active.push(collab);
  await writeStore(store);
}

/**
 * Reject a pending collaboration, moving it to the rejected list.
 */
export async function rejectCollaboration(
  collaborationId: string,
  reason: string,
): Promise<void> {
  const store = await readStore();
  const idx = store.pending.findIndex((c) => c.id === collaborationId);
  if (idx === -1) {
    throw new Error(`Collaboration ${collaborationId} not found in pending.`);
  }
  const [collab] = store.pending.splice(idx, 1);
  collab.status = 'rejected';
  collab.updatedAt = new Date().toISOString();
  collab.rejectionReason = reason;
  store.rejected.push(collab);
  await writeStore(store);
}

/**
 * List all pending collaborations for a given agent ID or handle.
 */
export async function listPendingCollaborations(
  agentId: string,
): Promise<Collaboration[]> {
  const store = await readStore();
  return store.pending.filter(
    (c) => c.toAgent === agentId || c.fromAgent === agentId,
  );
}
