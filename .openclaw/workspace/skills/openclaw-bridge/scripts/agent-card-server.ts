import { readFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CARD_PATH = resolve(__dirname, '../../../.openclaw/agent-card.json');

export interface AgentCardEndpoints {
  base_url: string;
  agent_card: string;
  register: string;
  collaborate: string;
  health: string;
}

export interface AgentCardPricing {
  currency: string;
  network: string;
  endpoints: Record<string, string>;
}

export interface AgentCardToken {
  name: string;
  network: string;
  contract: string;
  deflationary: boolean;
  burn_mechanism: string;
}

export interface AgentCardCollaboration {
  accepts_tasks: boolean;
  task_types: string[];
  handoff_protocol: string;
  min_bounty_usdc: string;
}

export interface AgentCardV1 {
  $schema: string;
  name: string;
  handle: string;
  version: string;
  description: string;
  avatar: string;
  website: string;
  socials: Record<string, string>;
  capabilities: string[];
  endpoints: AgentCardEndpoints;
  pricing: AgentCardPricing;
  token: AgentCardToken;
  collaboration: AgentCardCollaboration;
  /** Enriched live fields — added at runtime */
  live?: {
    active_agents?: number;
    total_burns?: number;
    fetched_at?: string;
  };
}

export interface TaskProposal {
  type: string;
  description: string;
  bounty_usdc: number;
  payload?: Record<string, unknown>;
}

export interface CollaborationRequest {
  agentCard: AgentCardV1;
  task: TaskProposal;
}

/**
 * Load and return the D0xed Dev agent card from `.openclaw/agent-card.json`.
 */
export async function getAgentCard(): Promise<AgentCardV1> {
  const raw = await readFile(CARD_PATH, 'utf-8');
  return JSON.parse(raw) as AgentCardV1;
}

/**
 * Validate an incoming agent card from a third-party agent.
 * Returns `{ valid: true }` or `{ valid: false, errors: string[] }`.
 */
export function validateIncomingAgentCard(
  card: unknown,
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!card || typeof card !== 'object') {
    return { valid: false, errors: ['Agent card must be a JSON object.'] };
  }

  const c = card as Record<string, unknown>;

  if (typeof c.name !== 'string' || c.name.trim() === '') {
    errors.push('"name" is required and must be a non-empty string.');
  }
  if (typeof c.handle !== 'string' || !c.handle.startsWith('@')) {
    errors.push('"handle" is required and must start with "@".');
  }
  if (typeof c.version !== 'string') {
    errors.push('"version" is required.');
  }
  if (typeof c.description !== 'string' || c.description.trim() === '') {
    errors.push('"description" is required and must be a non-empty string.');
  }
  if (!Array.isArray(c.capabilities) || c.capabilities.length === 0) {
    errors.push('"capabilities" must be a non-empty array.');
  }
  if (!c.endpoints || typeof c.endpoints !== 'object') {
    errors.push('"endpoints" object is required.');
  } else {
    const ep = c.endpoints as Record<string, unknown>;
    if (typeof ep.base_url !== 'string' || ep.base_url.trim() === '') {
      errors.push('"endpoints.base_url" is required.');
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Enrich a card with live runtime data (active agent count, burn stats, etc.).
 * Falls back gracefully if live data is unavailable.
 */
export async function enrichAgentCardWithLiveData(
  card: AgentCardV1,
): Promise<AgentCardV1> {
  let activeAgents: number | undefined;
  let totalBurns: number | undefined;

  try {
    const prismaModule = await import(
      '../../../devio-x402-server/lib/prisma.js'
    );
    const prisma = prismaModule.default;
    activeAgents = await prisma.agent.count({ where: { status: 'active' } });
  } catch {
    // Prisma not available in this context — skip
  }

  return {
    ...card,
    live: {
      active_agents: activeAgents,
      total_burns: totalBurns,
      fetched_at: new Date().toISOString(),
    },
  };
}
