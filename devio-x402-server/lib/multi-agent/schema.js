/**
 * Multi-Agent Message Schema & Handoff Protocol
 *
 * Defines the shape of inter-agent handoff messages and validates
 * incoming handoff requests from agent endpoints.
 *
 * Handoff types:
 *   assign     — Task assigned to an agent (system-generated)
 *   progress   — Agent reports it has started / is making progress
 *   handoff    — Agent delegates task to a different agent
 *   complete   — Agent marks task done with a result payload
 *   fail       — Agent marks task failed with an error message
 */

export const VALID_HANDOFF_TYPES = ['assign', 'progress', 'handoff', 'complete', 'fail'];

/**
 * Build a handoff chain entry.
 *
 * @param {object} params
 * @param {string} params.fromAgent   - Wallet address or ID of the sender
 * @param {string|null} params.toAgent - Wallet address or ID of the recipient (null if none)
 * @param {string} params.type        - One of VALID_HANDOFF_TYPES
 * @param {object} [params.payload]   - Extra context for this step
 * @returns {object}                  - Serialisable handoff entry
 */
export function createHandoffEntry({ fromAgent, toAgent = null, type, payload = {} }) {
  if (!VALID_HANDOFF_TYPES.includes(type)) {
    throw new Error(
      `Invalid handoff type "${type}". Must be one of: ${VALID_HANDOFF_TYPES.join(', ')}`,
    );
  }
  return {
    from_agent: fromAgent,
    to_agent: toAgent,
    type,
    payload,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Validate a handoff request body from the API.
 *
 * @param {object} body - Parsed request body
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateHandoffRequest(body) {
  const errors = [];
  const { type, agent_id, payload } = body ?? {};

  if (!type || !VALID_HANDOFF_TYPES.includes(type)) {
    errors.push(`"type" is required and must be one of: ${VALID_HANDOFF_TYPES.join(', ')}`);
  }
  if (!agent_id || typeof agent_id !== 'string' || agent_id.trim() === '') {
    errors.push('"agent_id" is required (the agent making this update).');
  }
  if (type === 'complete' && (!payload || payload.result === undefined)) {
    errors.push('"payload.result" is required when type is "complete".');
  }
  if (type === 'fail' && (!payload || !payload.error)) {
    errors.push('"payload.error" is required when type is "fail".');
  }
  if (type === 'handoff' && (!payload || !payload.to_agent_id)) {
    errors.push('"payload.to_agent_id" is required when type is "handoff".');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Map a handoff type to the resulting task status.
 *
 * @param {string} type - Handoff type
 * @returns {string|null} - New TaskStatus value, or null if type is unknown
 */
export function getNextStatus(type) {
  const map = {
    assign: 'assigned',
    progress: 'in_progress',
    handoff: 'assigned',
    complete: 'completed',
    fail: 'failed',
  };
  return map[type] ?? null;
}
