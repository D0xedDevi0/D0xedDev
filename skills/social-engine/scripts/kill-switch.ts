/**
 * Social Engine — Kill Switch
 *
 * File-based emergency stop that immediately halts all automated posting.
 * State is persisted to `data/kill-switch.json` so it survives process
 * restarts and can be controlled from the x402 server process (which runs
 * separately from the social-engine PM2 process).
 *
 * Controlled via the admin API endpoints:
 *   POST /api/social/kill   — activate
 *   POST /api/social/revive — deactivate
 */

import { readFile, writeFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const KILL_SWITCH_PATH = resolve(__dirname, '../data/kill-switch.json');

// ─── Types ────────────────────────────────────────────────────────────────────

interface KillSwitchState {
  killed: boolean;
  killedAt: string | null;
}

// ─── File I/O ─────────────────────────────────────────────────────────────────

async function readState(): Promise<KillSwitchState> {
  try {
    const raw = await readFile(KILL_SWITCH_PATH, 'utf-8');
    return JSON.parse(raw) as KillSwitchState;
  } catch {
    return { killed: false, killedAt: null };
  }
}

async function writeState(state: KillSwitchState): Promise<void> {
  await writeFile(KILL_SWITCH_PATH, JSON.stringify(state, null, 2), 'utf-8');
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Activate the kill switch — stops all automated posting.
 */
export async function kill(): Promise<void> {
  const killedAt = new Date().toISOString();
  await writeState({ killed: true, killedAt });
  console.error(
    JSON.stringify({
      alert: 'kill-switch-activated',
      killedAt,
    }),
  );
}

/**
 * Deactivate the kill switch — resume automated posting.
 */
export async function revive(): Promise<void> {
  await writeState({ killed: false, killedAt: null });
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
export async function isKilled(): Promise<boolean> {
  const state = await readState();
  return state.killed;
}

/**
 * Get the current kill switch status.
 */
export async function getStatus(): Promise<{ killed: boolean; killedAt: string | null }> {
  return readState();
}

/** Bundled kill switch API. */
export const killSwitch = {
  kill,
  revive,
  isKilled,
  getStatus,
};
