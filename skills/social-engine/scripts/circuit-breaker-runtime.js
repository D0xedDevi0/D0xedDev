import { readFile, writeFile } from 'fs/promises';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const STATE_PATH = resolve(__dirname, '../data/circuit-breaker.json');

async function readState() {
  try {
    const raw = await readFile(STATE_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === 'ENOENT') {
      return { consecutiveBlocks: 0, trippedAt: null };
    }
    console.error('[circuit-breaker] Failed to read state:', err);
    throw err;
  }
}

async function writeState(state) {
  await writeFile(STATE_PATH, JSON.stringify(state, null, 2), 'utf-8');
}

function getThreshold() {
  const env = process.env.SOCIAL_CIRCUIT_BREAKER_THRESHOLD;
  const parsed = env ? parseInt(env, 10) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 5;
}

export async function recordBlock() {
  const state = await readState();
  state.consecutiveBlocks += 1;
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

export async function recordSuccess() {
  await writeState({ consecutiveBlocks: 0, trippedAt: null });
}

export async function isTripped() {
  const state = await readState();
  return state.trippedAt !== null;
}

export async function getStatus() {
  const state = await readState();
  return {
    tripped: state.trippedAt !== null,
    consecutiveBlocks: state.consecutiveBlocks,
    threshold: getThreshold(),
    trippedAt: state.trippedAt,
  };
}

export async function reset() {
  await writeState({ consecutiveBlocks: 0, trippedAt: null });
  console.log('[circuit-breaker] Manually reset');
}

export const circuitBreaker = {
  recordBlock,
  recordSuccess,
  isTripped,
  getStatus,
  reset,
};
