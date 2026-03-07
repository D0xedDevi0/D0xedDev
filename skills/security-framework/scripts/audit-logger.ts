/**
 * skills/security-framework/scripts/audit-logger.ts
 *
 * Structured audit logging for mutations and security events.
 * Dual-write: console (stdout) + append-only JSON file at logs/audit-YYYY-MM-DD.json.
 *
 * File rotation hint: set MAX_AUDIT_LOG_DAYS (default: 30) in your environment to
 * indicate how many days of audit logs to retain. Actual rotation/pruning must be
 * handled by an external cron or log management tool (e.g. logrotate, PM2 log rotate).
 */

import { randomUUID } from 'crypto';
import { appendFile, mkdir } from 'fs/promises';
import { join, resolve } from 'path';
import { fileURLToPath } from 'url';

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

// ── File persistence ──────────────────────────────────────────────────────────

// Resolve the logs/ directory relative to the repo root (three levels up from this file).
// __filename is not available in all TypeScript compilation targets, so we construct it.
const _repoRoot = resolve(fileURLToPath(import.meta.url), '..', '..', '..', '..');
const LOGS_DIR = join(_repoRoot, 'logs');

/**
 * Return the audit log file path for today's date, e.g. logs/audit-2026-03-07.json
 */
function auditLogPath(): string {
  const date = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  return join(LOGS_DIR, `audit-${date}.json`);
}

/**
 * Append a log entry to today's audit log file.
 * Fire-and-forget — errors are swallowed so a file-system issue never breaks the API.
 */
function persistToFile(line: string): void {
  mkdir(LOGS_DIR, { recursive: true })
    .then(() => appendFile(auditLogPath(), line + '\n', 'utf8'))
    .catch((err) => {
      // Non-fatal — console is the fallback. Log at debug level so persistent
      // failures are visible during development without breaking the API.
      console.debug('[audit-logger] Failed to write audit log file:', (err as NodeJS.ErrnoException).code ?? err);
    });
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
  const serialised = JSON.stringify(entry);
  console.log(serialised);
  persistToFile(serialised);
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
  const serialised = JSON.stringify(entry);
  console.warn(serialised);
  persistToFile(serialised);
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
  const serialised = JSON.stringify(entry);
  console.log(serialised);
  persistToFile(serialised);
}
