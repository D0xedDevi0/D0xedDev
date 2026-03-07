/**
 * Trading Engine — Kill-Switch
 *
 * File-based runtime kill-switch for the D0xedDev trading engine.
 * Yo fam — if something goes sideways during live trading, this is your
 * emergency brake. Activate it via CLI, API endpoint, or auto circuit-breaker.
 *
 * Kill-switch state is persisted to `data/kill-switch.json` so it survives
 * process restarts and can be toggled externally (e.g. from SSH or a cron job).
 *
 * Circuit-breaker conditions (auto-activate):
 *   - Daily realized loss ≥ DAILY_LOSS_LIMIT_ETH (default 0.05 ETH)
 *   - Cumulative unrealized drawdown ≥ MAX_DRAWDOWN_ETH (default 0.1 ETH)
 *   - Consecutive failed trades ≥ MAX_FAILED_TRADES (default 5)
 *
 * CLI usage:
 *   npx tsx skills/trading-engine/scripts/kill-switch.ts status
 *   npx tsx skills/trading-engine/scripts/kill-switch.ts activate "Emergency stop by Cody"
 *   npx tsx skills/trading-engine/scripts/kill-switch.ts deactivate
 */

import { readFile, writeFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const KILL_SWITCH_PATH = resolve(__dirname, '../data/kill-switch.json');

// ─── Types ────────────────────────────────────────────────────────────────────

export interface KillSwitchStatus {
  killed: boolean;
  reason: string;
  killedAt: string;
  killedBy: string;
}

// ─── File I/O ─────────────────────────────────────────────────────────────────

async function readKillSwitch(): Promise<KillSwitchStatus> {
  try {
    const raw = await readFile(KILL_SWITCH_PATH, 'utf-8');
    return JSON.parse(raw) as KillSwitchStatus;
  } catch {
    // If file is missing or corrupt, treat as not killed (safe default)
    return { killed: false, reason: '', killedAt: '', killedBy: '' };
  }
}

async function writeKillSwitch(status: KillSwitchStatus): Promise<void> {
  await writeFile(KILL_SWITCH_PATH, JSON.stringify(status, null, 2), 'utf-8');
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Returns true if the kill-switch is currently active.
 * This is a lightweight read — safe to call inside hot loops.
 */
export async function isKilled(): Promise<boolean> {
  try {
    const status = await readKillSwitch();
    return status.killed === true;
  } catch {
    // On read error, do NOT block trading (fail open is safer than fail closed
    // in an emergency-stop context where a corrupt file shouldn't lock funds)
    return false;
  }
}

/**
 * Returns the full kill-switch status object.
 */
export async function getKillSwitchStatus(): Promise<KillSwitchStatus> {
  return readKillSwitch();
}

/**
 * Activate the kill-switch, halting new trade execution.
 *
 * @param reason   Human-readable reason for the stop.
 * @param killedBy Identifier of who/what triggered this (e.g. 'circuit-breaker', wallet address, 'CLI').
 */
export async function activateKillSwitch(reason: string, killedBy = 'unknown'): Promise<void> {
  const status: KillSwitchStatus = {
    killed: true,
    reason,
    killedAt: new Date().toISOString(),
    killedBy,
  };
  await writeKillSwitch(status);
  console.log(JSON.stringify({
    event: 'kill_switch',
    action: 'activated',
    reason,
    killedBy,
    killedAt: status.killedAt,
  }));
  console.log(`🛑 [KILL-SWITCH] Trading halted: ${reason}`);
}

/**
 * Deactivate the kill-switch, allowing new trade execution to resume.
 */
export async function deactivateKillSwitch(): Promise<void> {
  const status: KillSwitchStatus = {
    killed: false,
    reason: '',
    killedAt: '',
    killedBy: '',
  };
  await writeKillSwitch(status);
  console.log(JSON.stringify({
    event: 'kill_switch',
    action: 'deactivated',
    timestamp: new Date().toISOString(),
  }));
  console.log('✅ [KILL-SWITCH] Trading resumed — kill-switch deactivated.');
}

// ─── Circuit breaker ──────────────────────────────────────────────────────────

const dailyLossLimitEth = parseFloat(process.env.DAILY_LOSS_LIMIT_ETH ?? '0.05');
const maxDrawdownEth    = parseFloat(process.env.MAX_DRAWDOWN_ETH    ?? '0.1');
const maxFailedTrades   = parseInt(process.env.MAX_FAILED_TRADES     ?? '5', 10);

/** Tracks consecutive failed trade count in-process (resets on restart). */
let consecutiveFailedTrades = 0;

/**
 * Record a failed trade attempt. If the consecutive-failure threshold is
 * reached, automatically activates the kill-switch.
 */
export async function recordFailedTrade(): Promise<void> {
  consecutiveFailedTrades += 1;
  if (consecutiveFailedTrades >= maxFailedTrades) {
    await activateKillSwitch(
      `Auto circuit-breaker: ${consecutiveFailedTrades} consecutive failed trades (threshold: ${maxFailedTrades})`,
      'circuit-breaker',
    );
  }
}

/**
 * Reset the consecutive-failure counter after a successful trade.
 */
export function recordSuccessfulTrade(): void {
  consecutiveFailedTrades = 0;
}

/**
 * Check portfolio P&L against circuit-breaker thresholds and activate the
 * kill-switch if any threshold is breached.
 *
 * @param dailyLossEth        Realised losses today (ETH).
 * @param unrealizedDrawdownEth Cumulative unrealised loss across open positions (ETH).
 */
export async function checkCircuitBreakers(
  dailyLossEth: number,
  unrealizedDrawdownEth: number,
): Promise<void> {
  if (dailyLossEth >= dailyLossLimitEth) {
    await activateKillSwitch(
      `Auto circuit-breaker: daily loss ${dailyLossEth.toFixed(4)} ETH reached limit ${dailyLossLimitEth} ETH`,
      'circuit-breaker',
    );
    return;
  }

  if (unrealizedDrawdownEth >= maxDrawdownEth) {
    await activateKillSwitch(
      `Auto circuit-breaker: unrealised drawdown ${unrealizedDrawdownEth.toFixed(4)} ETH reached limit ${maxDrawdownEth} ETH`,
      'circuit-breaker',
    );
  }
}

// ─── CLI entry-point ─────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const [, , command, ...args] = process.argv;

  switch (command) {
    case 'status': {
      const status = await getKillSwitchStatus();
      console.log('🛑 Kill-switch status:', JSON.stringify(status, null, 2));
      break;
    }
    case 'activate': {
      const reason = args[0] ?? 'Manual activation via CLI';
      const by     = args[1] ?? 'CLI';
      await activateKillSwitch(reason, by);
      break;
    }
    case 'deactivate': {
      await deactivateKillSwitch();
      break;
    }
    default: {
      console.log(`Usage:
  npx tsx skills/trading-engine/scripts/kill-switch.ts status
  npx tsx skills/trading-engine/scripts/kill-switch.ts activate "reason" [killedBy]
  npx tsx skills/trading-engine/scripts/kill-switch.ts deactivate`);
      process.exit(1);
    }
  }
}

// Run CLI when this file is the entry point (i.e. executed directly via tsx/node)
const currentFile = fileURLToPath(import.meta.url);
const entryFile   = process.argv[1] ? resolve(process.argv[1]) : '';
if (currentFile === entryFile) {
  main().catch((err) => {
    console.error('Kill-switch CLI error:', err);
    process.exit(1);
  });
}
