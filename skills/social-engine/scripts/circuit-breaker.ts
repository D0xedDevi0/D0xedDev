/**
 * Social Engine — Circuit Breaker
 *
 * File-based circuit breaker that tracks consecutive content filter blocks
 * and trips to halt posting when too many blocks occur in a row.
 * State is persisted to `data/circuit-breaker.json` so it survives process
 * restarts and can be read/reset from the x402 server process.
 *
 * Configurable via SOCIAL_CIRCUIT_BREAKER_THRESHOLD env var (default: 5).
 */

import { readFile, writeFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const STATE_PATH = resolve(__dirname, '../data/circuit-breaker.json');

// ─── Types ────────────────────────────────────────────────────────────────────

interface CircuitBreakerState {
  consecutiveBlocks: number;
  trippedAt: string | null;
}

// ─── File I/O ─────────────────────────────────────────────────────────────────

async function readState(): Promise<CircuitBreakerState> {
  try {
    const raw = await readFile(STATE_PATH, 'utf-8');
    return JSON.parse(raw) as CircuitBreakerState;
  } catch {
    return { consecutiveBlocks: 0, trippedAt: null };
  }
}

async function writeState(state: CircuitBreakerState): Promise<void> {
  await writeFile(STATE_PATH, JSON.stringify(state, null, 2), 'utf-8');
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getThreshold(): number {
  const env = process.env.SOCIAL_CIRCUIT_BREAKER_THRESHOLD;
  const parsed = env ? parseInt(env, 10) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 5;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Record a content filter block. Trips the breaker if consecutive
 * blocks reach the configured threshold.
 */
export async function recordBlock(): Promise<void> {
  const state = await readState();
  state.consecutiveBlocks++;
  const threshold = getThreshold();
  console.warn(
    `[circuit-breaker] Block recorded (${state.consecutiveBlocks}/${threshold})`,
  );

  if (state.consecutiveBlocks >= threshold && !state.trippedAt) {
    state.trippedAt = new Date().toISOString();
    console.error(
      JSON.stringify({
        alert: 'circuit-breaker-tripped',
        consecutiveBlocks: state.consecutiveBlocks,
        threshold,
        trippedAt: state.trippedAt,
      }),
    );
  }

  await writeState(state);
}

/**
 * Record a successful post — resets the consecutive block counter.
 */
export async function recordSuccess(): Promise<void> {
  await writeState({ consecutiveBlocks: 0, trippedAt: null });
}

/**
 * Check whether the circuit breaker is currently tripped.
 */
export async function isTripped(): Promise<boolean> {
  const state = await readState();
  return state.trippedAt !== null;
}

/**
 * Get the current circuit breaker status.
 */
export async function getStatus(): Promise<{
  tripped: boolean;
  consecutiveBlocks: number;
  threshold: number;
  trippedAt: string | null;
}> {
  const state = await readState();
  return {
    tripped: state.trippedAt !== null,
    consecutiveBlocks: state.consecutiveBlocks,
    threshold: getThreshold(),
    trippedAt: state.trippedAt,
  };
}

/**
 * Manually reset the circuit breaker.
 */
export async function reset(): Promise<void> {
  await writeState({ consecutiveBlocks: 0, trippedAt: null });
  console.log('[circuit-breaker] Manually reset');
}

/** Bundled circuit breaker API. */
export const circuitBreaker = {
  recordBlock,
  recordSuccess,
  isTripped,
  getStatus,
  reset,
};
