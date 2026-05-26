import {
  getStatus,
  isKilled,
  kill as _kill,
  killSwitch,
  revive as _revive,
} from './kill-switch-runtime.js';

export async function kill() {
  return _kill();
}

export async function revive() {
  return _revive();
}

export { getStatus, isKilled, killSwitch };
