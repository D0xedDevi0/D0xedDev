/**
 * skills/security-framework/scripts/audit-logger.ts
 *
 * Structured audit logging for mutations and security events.
 * Currently writes to console (stdout). Future: persist to Postgres via Prisma.
 */

import { randomUUID } from 'crypto';

// ── Types ─────────────────────────────────────────────────────────────────────

export type SecurityEventType =
  | 'auth_failure'
  | 'rate_limit'
  | 'invalid_input'
  | 'suspicious_activity';

interface BaseLogEntry {
  requestId: string;
  timestamp: string;
}

interface MutationLogEntry extends BaseLogEntry {
  type: 'mutation';
  action: string;
  actor: string;
  target: string;
  details: Record<string, unknown>;
}

interface SecurityLogEntry extends BaseLogEntry {
  type: 'security_event';
  eventType: SecurityEventType;
  details: Record<string, unknown>;
}

interface ApiAccessLogEntry extends BaseLogEntry {
  type: 'api_access';
  method: string;
  path: string;
  ip: string;
  userAgent: string;
  statusCode: number;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function buildBase(): BaseLogEntry {
  return {
    requestId: randomUUID(),
    timestamp: new Date().toISOString(),
  };
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Log a state-changing operation (create, update, delete, etc.).
 *
 * @param action   Short verb describing the operation (e.g. `"agent:create"`).
 * @param actor    Identifier of the entity performing the action (wallet or user ID).
 * @param target   Identifier of the resource being acted upon (agent ID, task hash, etc.).
 * @param details  Arbitrary key/value context for the operation.
 */
export function logMutation(
  action: string,
  actor: string,
  target: string,
  details: Record<string, unknown>,
): void {
  const entry: MutationLogEntry = {
    ...buildBase(),
    type: 'mutation',
    action,
    actor,
    target,
    details,
  };
  console.log(JSON.stringify(entry));
}

/**
 * Log a security-relevant event such as an authentication failure or rate-limit hit.
 *
 * @param eventType  Category of security event.
 * @param details    Arbitrary key/value context (avoid logging raw secrets/tokens).
 */
export function logSecurityEvent(
  eventType: SecurityEventType,
  details: Record<string, unknown>,
): void {
  const entry: SecurityLogEntry = {
    ...buildBase(),
    type: 'security_event',
    eventType,
    details,
  };
  console.warn(JSON.stringify(entry));
}

/**
 * Log an inbound API request.
 *
 * @param method      HTTP method (GET, POST, …).
 * @param path        Request path.
 * @param ip          Client IP address.
 * @param userAgent   User-Agent header value.
 * @param statusCode  HTTP status code returned.
 */
export function logApiAccess(
  method: string,
  path: string,
  ip: string,
  userAgent: string,
  statusCode: number,
): void {
  const entry: ApiAccessLogEntry = {
    ...buildBase(),
    type: 'api_access',
    method,
    path,
    ip,
    userAgent,
    statusCode,
  };
  console.log(JSON.stringify(entry));
}
