/**
 * Social Engine — Circuit Breaker
 * Tracks consecutive content filter blocks and trips to halt posting
 * when too many blocks occur in a row.
 *
 * Configurable via SOCIAL_CIRCUIT_BREAKER_THRESHOLD env var (default: 5).
 */

// ─── State ────────────────────────────────────────────────────────────────────

let _consecutiveBlocks = 0;
let _trippedAt: string | null = null;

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
export function recordBlock(): void {
  _consecutiveBlocks++;
  const threshold = getThreshold();
  console.warn(
    `[circuit-breaker] Block recorded (${_consecutiveBlocks}/${threshold})`,
  );

  if (_consecutiveBlocks >= threshold && !_trippedAt) {
    _trippedAt = new Date().toISOString();
    console.error(
      JSON.stringify({
        alert: 'circuit-breaker-tripped',
        consecutiveBlocks: _consecutiveBlocks,
        threshold,
        trippedAt: _trippedAt,
      }),
    );
  }
}

/**
 * Record a successful post — resets the consecutive block counter.
 */
export function recordSuccess(): void {
  _consecutiveBlocks = 0;
}

/**
 * Check whether the circuit breaker is currently tripped.
 */
export function isTripped(): boolean {
  return _trippedAt !== null;
}

/**
 * Get the current circuit breaker status.
 */
export function getStatus(): {
  tripped: boolean;
  consecutiveBlocks: number;
  threshold: number;
  trippedAt: string | null;
} {
  return {
    tripped: isTripped(),
    consecutiveBlocks: _consecutiveBlocks,
    threshold: getThreshold(),
    trippedAt: _trippedAt,
  };
}

/**
 * Manually reset the circuit breaker.
 */
export function reset(): void {
  _consecutiveBlocks = 0;
  _trippedAt = null;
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
