/**
 * devio-x402-server/lib/security-utils.js
 *
 * JavaScript shim that mirrors the TypeScript security-framework utilities
 * for direct use by the Express server (no compilation step required).
 *
 * Source of truth: skills/security-framework/scripts/
 */

import { randomUUID } from 'crypto';
import { getAddress } from 'ethers';

// ── Whitelist of known agent capability types ─────────────────────────────────

export const KNOWN_CAPABILITIES = new Set([
  'trading', 'analysis', 'social', 'scam-detection', 'data-fetch',
  'notification', 'governance', 'bridge', 'swap', 'nft', 'defi', 'other',
]);

// ── Input Validators ──────────────────────────────────────────────────────────

/**
 * Validate and checksum an Ethereum address.
 * @param {string} address
 * @returns {boolean}
 */
export function validateEthAddress(address) {
  try {
    getAddress(address);
    return true;
  } catch {
    return false;
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Validate UUIDv4 format.
 * @param {string} id
 * @returns {boolean}
 */
export function validateUuid(id) {
  return UUID_RE.test(id);
}

/**
 * Strip HTML/script tags and enforce max length.
 * @param {string} input
 * @param {number} [maxLength=500]
 * @returns {string}
 */
export function sanitizeString(input, maxLength = 500) {
  return input
    .replace(/[<>]/g, '')          // Remove all angle brackets (eliminates all HTML tags)
    .replace(/javascript:/gi, '')
    .replace(/data:/gi, '')
    .replace(/vbscript:/gi, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Validate a USDC pricing amount (> 0, ≤ 6 decimal places).
 * @param {number} amount
 * @returns {boolean}
 */
export function validatePricingUsdc(amount) {
  if (typeof amount !== 'number' || !isFinite(amount)) return false;
  if (amount <= 0) return false;
  const str = amount.toString();
  const dotIndex = str.indexOf('.');
  if (dotIndex === -1) return true;
  return str.length - dotIndex - 1 <= 6;
}

/**
 * Validate that every capability in `caps` is from the known whitelist.
 * @param {string[]} caps
 * @returns {boolean}
 */
export function validateCapabilities(caps) {
  if (!Array.isArray(caps)) return false;
  return caps.every((c) => typeof c === 'string' && KNOWN_CAPABILITIES.has(c));
}

/**
 * Composed validator for the POST /api/agents request body.
 * @param {object} body
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateAgentRegistration(body) {
  const errors = [];

  if (!body.name || typeof body.name !== 'string' || body.name.trim() === '') {
    errors.push('"name" is required and must be a non-empty string.');
  } else if (body.name.trim().length > 100) {
    errors.push('"name" must be 100 characters or fewer.');
  }

  if (!body.wallet || typeof body.wallet !== 'string') {
    errors.push('"wallet" is required and must be a string.');
  } else if (!validateEthAddress(body.wallet)) {
    errors.push('"wallet" must be a valid checksummed Ethereum address.');
  }

  if (!body.signature || typeof body.signature !== 'string') {
    errors.push('"signature" is required.');
  }

  if (body.timestamp === undefined || typeof body.timestamp !== 'number') {
    errors.push('"timestamp" is required and must be a Unix timestamp (number).');
  }

  if (body.capabilities !== undefined) {
    if (!Array.isArray(body.capabilities)) {
      errors.push('"capabilities" must be an array of strings.');
    } else if (!validateCapabilities(body.capabilities)) {
      errors.push(`"capabilities" contains unknown values. Allowed: ${[...KNOWN_CAPABILITIES].join(', ')}`);
    }
  }

  if (body.pricing_usdc !== undefined) {
    const n = Number(body.pricing_usdc);
    if (!validatePricingUsdc(n)) {
      errors.push('"pricing_usdc" must be a positive number with at most 6 decimal places.');
    }
  }

  if (body.status !== undefined && body.status !== 'active' && body.status !== 'inactive') {
    errors.push('"status" must be "active" or "inactive".');
  }

  if (body.description !== undefined && typeof body.description === 'string') {
    if (body.description.length > 1000) {
      errors.push('"description" must be 1000 characters or fewer.');
    }
  }

  return { valid: errors.length === 0, errors };
}

// ── Audit Logger ──────────────────────────────────────────────────────────────

function buildBase() {
  return { requestId: randomUUID(), timestamp: new Date().toISOString() };
}

/**
 * Log a state-changing operation.
 * @param {string} action
 * @param {string} actor
 * @param {string} target
 * @param {Record<string, unknown>} details
 */
export function logMutation(action, actor, target, details) {
  console.log(JSON.stringify({ ...buildBase(), type: 'mutation', action, actor, target, details }));
}

/**
 * Log a security-relevant event.
 * @param {'auth_failure'|'rate_limit'|'invalid_input'|'suspicious_activity'} eventType
 * @param {Record<string, unknown>} details
 */
export function logSecurityEvent(eventType, details) {
  console.warn(JSON.stringify({ ...buildBase(), type: 'security_event', eventType, details }));
}

/**
 * Log an inbound API request.
 * @param {string} method
 * @param {string} path
 * @param {string} ip
 * @param {string} userAgent
 * @param {number} statusCode
 */
export function logApiAccess(method, path, ip, userAgent, statusCode) {
  console.log(JSON.stringify({ ...buildBase(), type: 'api_access', method, path, ip, userAgent, statusCode }));
}
