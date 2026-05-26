import { readFile, writeFile } from 'fs/promises';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const KILL_SWITCH_PATH = resolve(__dirname, '../data/kill-switch.json');

async function readState() {
  try {
    const raw = await readFile(KILL_SWITCH_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === 'ENOENT') {
      return { killed: false, killedAt: null };
    }
    console.error('[kill-switch] Failed to read state:', err);
    throw err;
  }
}

async function writeState(state) {
  await writeFile(KILL_SWITCH_PATH, JSON.stringify(state, null, 2), 'utf-8');
}

export async function kill() {
  const killedAt = new Date().toISOString();
  await writeState({ killed: true, killedAt });
  console.error(
    JSON.stringify({
      alert: 'kill-switch-activated',
      killedAt,
    }),
  );
}

export async function revive() {
  await writeState({ killed: false, killedAt: null });
  console.log(
    JSON.stringify({
      alert: 'kill-switch-deactivated',
      revivedAt: new Date().toISOString(),
    }),
  );
}

export async function isKilled() {
  const state = await readState();
  return state.killed;
}

export async function getStatus() {
  return readState();
}

export const killSwitch = {
  kill,
  revive,
  isKilled,
  getStatus,
};
