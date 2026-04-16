/**
 * Social Engine — Kill Switch
 * Emergency stop that immediately halts all automated posting.
 *
 * Controlled via the admin API endpoints:
 *   POST /api/social/kill   — activate
 *   POST /api/social/revive — deactivate
 */

// ─── State ────────────────────────────────────────────────────────────────────

let _killed = false;
let _killedAt: string | null = null;

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Activate the kill switch — stops all automated posting.
 */
export function kill(): void {
  _killed = true;
  _killedAt = new Date().toISOString();
  console.error(
    JSON.stringify({
      alert: 'kill-switch-activated',
      killedAt: _killedAt,
    }),
  );
}

/**
 * Deactivate the kill switch — resume automated posting.
 */
export function revive(): void {
  _killed = false;
  _killedAt = null;
  console.log(
    JSON.stringify({
      alert: 'kill-switch-deactivated',
      revivedAt: new Date().toISOString(),
    }),
  );
}

/**
 * Check whether the kill switch is currently active.
 */
export function isKilled(): boolean {
  return _killed;
}

/**
 * Get the current kill switch status.
 */
export function getStatus(): { killed: boolean; killedAt: string | null } {
  return { killed: _killed, killedAt: _killedAt };
}

/** Bundled kill switch API. */
export const killSwitch = {
  kill,
  revive,
  isKilled,
  getStatus,
};
