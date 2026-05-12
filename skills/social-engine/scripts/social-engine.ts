/**
 * Social Engine — Orchestrator
 * Ties together the scheduler, mention monitor, and safety controls.
 * Mirrors the trading-engine.ts pattern.
 */

import { startScheduler, runScheduledPost } from './scheduler.js';
import { startMentionMonitor } from './mention-monitor.js';
import { killSwitch } from './kill-switch.js';
import { circuitBreaker } from './circuit-breaker.js';
import {
  canPollTwitterMentions,
  formatSocialRuntimeDiagnostics,
  getSocialRuntimeDiagnostics,
} from './social-runtime.js';

// ─── Startup banner ───────────────────────────────────────────────────────────

async function printBanner(): Promise<void> {
  const isDryRun = process.env.SOCIAL_DRY_RUN !== 'false';
  const postInterval = process.env.SOCIAL_POST_INTERVAL_MINUTES ?? '60';
  const mode = isDryRun ? 'DRY RUN (no real posts)' : '🔴 LIVE POSTING';
  const ksStatus = (await killSwitch.isKilled()) ? '🛑 KILLED' : '✅ OK';
  const cbStatus = (await circuitBreaker.isTripped()) ? '⚡ TRIPPED' : '✅ OK';

  console.log(`
╔════════════════════════════════════════════════╗
║     D0xedDev Social Engine v1.0.0              ║
║     Twitter/X — Devio Persona                  ║
╠════════════════════════════════════════════════╣
║  Mode: ${mode.padEnd(39)} ║
║  Post interval: ${(postInterval + ' min').padEnd(30)} ║
║  Mention monitor: every 5 min${' '.repeat(17)} ║
║  Kill switch: ${ksStatus.padEnd(33)} ║
║  Circuit breaker: ${cbStatus.padEnd(29)} ║
╚════════════════════════════════════════════════╝`);
}

function printRuntimeDiagnostics(): ReturnType<typeof getSocialRuntimeDiagnostics> {
  const diagnostics = getSocialRuntimeDiagnostics(process.env);
  for (const line of formatSocialRuntimeDiagnostics(diagnostics)) {
    console.log(line);
  }
  return diagnostics;
}

// ─── Main export ──────────────────────────────────────────────────────────────

export async function startSocialEngine(): Promise<void> {
  await printBanner();
  const diagnostics = printRuntimeDiagnostics();

  // 1. Post an initial tweet to verify everything is working
  console.log('[social-engine] Running initial scheduled post...');
  await runScheduledPost().catch((err) => {
    console.error('[social-engine] Initial post failed (non-fatal):', (err as Error).message);
  });

  // 2. Start the periodic posting scheduler
  startScheduler();

  // 3. Start mention monitoring
  if (canPollTwitterMentions(diagnostics)) {
    startMentionMonitor();
  } else {
    console.warn(
      '[social-engine] Mention monitor disabled — Twitter read path is not fully configured or dependency is missing.',
    );
  }

  console.log('[social-engine] Running. Press Ctrl+C to stop.');
}
