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

export interface CollaborationResponse {
  collaborationId: string;
  status: 'pending';
  message: string;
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
): Promise<CollaborationResponse> {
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
