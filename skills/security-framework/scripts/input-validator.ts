/**
 * skills/security-framework/scripts/input-validator.ts
 *
 * Input validation and sanitisation helpers for the D0xedDev Agent Hub.
 * Use these before any database write or state-changing operation.
 */

import { ethers } from 'ethers';

// ── Constants ─────────────────────────────────────────────────────────────────

/** Whitelist of recognised agent capability strings. */
export const KNOWN_CAPABILITIES: ReadonlySet<string> = new Set([
  'trading',
  'analysis',
  'social',
  'scam-detection',
  'data-fetch',
  'notification',
  'governance',
  'bridge',
  'swap',
  'nft',
  'defi',
  'other',
]);

// Remove now-unused module-level regex constants (sanitizeString uses inline patterns)
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// ── Primitive Validators ──────────────────────────────────────────────────────

/**
 * Validate and checksum an Ethereum address.
 * Returns `true` only for well-formed, checksummed (EIP-55) addresses.
 *
 * @param address  The string to validate.
 */
export function validateEthAddress(address: string): boolean {
  try {
    ethers.getAddress(address); // throws if invalid
    return true;
  } catch {
    return false;
  }
}

/**
 * Validate that `id` is a version-4 UUID.
 *
 * @param id  The string to validate.
 */
export function validateUuid(id: string): boolean {
  return UUID_RE.test(id);
}

/**
 * Strip HTML/script content from `input` and enforce a maximum length.
 * Removes all angle brackets, URL-scheme keywords, and enforces max length.
 *
 * @param input      The raw user-supplied string.
 * @param maxLength  Maximum number of characters to allow (default: 500).
 * @returns Sanitised string, truncated to `maxLength`.
 */
export function sanitizeString(input: string, maxLength = 500): string {
  return input
    .replace(/[<>]/g, '')            // Remove all angle brackets (eliminates all HTML tags)
    .replace(/javascript:/gi, '')
    .replace(/data:/gi, '')
    .replace(/vbscript:/gi, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Validate a USDC pricing amount.
 * Must be strictly positive and have at most 6 decimal places.
 *
 * @param amount  The numeric value to validate.
 */
export function validatePricingUsdc(amount: number): boolean {
  if (typeof amount !== 'number' || !isFinite(amount)) return false;
  if (amount <= 0) return false;
  // At most 6 decimal places (USDC native precision)
  const str = amount.toString();
  const dotIndex = str.indexOf('.');
  if (dotIndex === -1) return true;
  return str.length - dotIndex - 1 <= 6;
}

/**
 * Validate that every entry in `caps` is a known capability type.
 *
 * @param caps  Array of capability strings to validate.
 */
export function validateCapabilities(caps: string[]): boolean {
  if (!Array.isArray(caps)) return false;
  return caps.every((c) => typeof c === 'string' && KNOWN_CAPABILITIES.has(c));
}

// ── Composed Validator ────────────────────────────────────────────────────────

export interface AgentRegistrationBody {
  name?: unknown;
  wallet?: unknown;
  description?: unknown;
  capabilities?: unknown;
  endpoint_url?: unknown;
  pricing_usdc?: unknown;
  status?: unknown;
  version?: unknown;
  signature?: unknown;
  timestamp?: unknown;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validate the full request body for `POST /api/agents`.
 *
 * @param body  Raw request body (typed loosely — we validate each field).
 * @returns `{ valid, errors }` — `valid` is `false` when `errors` is non-empty.
 */
export function validateAgentRegistration(body: AgentRegistrationBody): ValidationResult {
  const errors: string[] = [];

  // Required: name
  if (!body.name || typeof body.name !== 'string' || (body.name as string).trim() === '') {
    errors.push('"name" is required and must be a non-empty string.');
  } else if ((body.name as string).trim().length > 100) {
    errors.push('"name" must be 100 characters or fewer.');
  }

  // Required: wallet
  if (!body.wallet || typeof body.wallet !== 'string') {
    errors.push('"wallet" is required and must be a string.');
  } else if (!validateEthAddress(body.wallet as string)) {
    errors.push('"wallet" must be a valid checksummed Ethereum address.');
  }

  // Required: signature
  if (!body.signature || typeof body.signature !== 'string') {
    errors.push('"signature" is required.');
  }

  // Required: timestamp
  if (body.timestamp === undefined || typeof body.timestamp !== 'number') {
    errors.push('"timestamp" is required and must be a Unix timestamp (number).');
  }

  // Optional: capabilities
  if (body.capabilities !== undefined) {
    if (!Array.isArray(body.capabilities)) {
      errors.push('"capabilities" must be an array of strings.');
    } else if (!validateCapabilities(body.capabilities as string[])) {
      errors.push(`"capabilities" contains unknown values. Allowed: ${[...KNOWN_CAPABILITIES].join(', ')}`);
    }
  }

  // Optional: pricing_usdc
  if (body.pricing_usdc !== undefined) {
    const n = Number(body.pricing_usdc);
    if (!validatePricingUsdc(n)) {
      errors.push('"pricing_usdc" must be a positive number with at most 6 decimal places.');
    }
  }

  // Optional: status
  if (body.status !== undefined && body.status !== 'active' && body.status !== 'inactive') {
    errors.push('"status" must be "active" or "inactive".');
  }

  // Optional: description — sanitise length
  if (body.description !== undefined && typeof body.description === 'string') {
    if ((body.description as string).length > 1000) {
      errors.push('"description" must be 1000 characters or fewer.');
    }
  }

  return { valid: errors.length === 0, errors };
}
