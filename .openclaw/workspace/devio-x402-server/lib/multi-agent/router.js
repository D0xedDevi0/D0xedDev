/**
 * Multi-Agent Router
 *
 * Given a required capability tag, finds the best available active agent
 * using a simple load-balancing strategy: fewest active tasks wins.
 *
 * Usage:
 *   import { routeTask } from './router.js';
 *   const agent = await routeTask('trading');
 */

import prisma from '../prisma.js';

/**
 * Find the best available agent for a given capability.
 *
 * Selection rules:
 *  1. Agent must be `active`
 *  2. Agent must have `capabilityRequired` in its `capabilities` array
 *  3. Tiebreak by fewest open tasks (pending + assigned + in_progress)
 *
 * @param {string} capabilityRequired  - Capability tag to match (e.g. "trading")
 * @returns {Promise<object|null>}      - Matched agent record, or null if none found
 */
export async function routeTask(capabilityRequired) {
  const candidates = await prisma.agent.findMany({
    where: {
      status: 'active',
      capabilities: { has: capabilityRequired },
    },
    include: {
      _count: {
        select: {
          tasks: {
            where: { status: { in: ['pending', 'assigned', 'in_progress'] } },
          },
        },
      },
    },
    orderBy: { created_at: 'asc' },
  });

  if (candidates.length === 0) return null;

  // Prefer the agent with the fewest active tasks (load balancing)
  candidates.sort((a, b) => a._count.tasks - b._count.tasks);
  return candidates[0];
}
