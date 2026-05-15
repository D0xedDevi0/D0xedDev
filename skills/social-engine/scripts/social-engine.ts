/**
 * Social Engine — Orchestrator
 * Ties together the scheduler, mention monitor, and safety controls.
 * Mirrors the trading-engine.ts pattern.
 */

import { startScheduler, runScheduledPost } from './scheduler.js';
import { startMentionMonitor } from './mention-monitor.js';
import { killSwitch } from './kill-switch.js';

function resolveMentionPollIntervalMs(): number {
  const seconds = Number(process.env.SOCIAL_MENTION_POLL_SECONDS ?? 300);
  const safeSeconds = Number.isFinite(seconds) && seconds > 0 ? seconds : 300;
  return safeSeconds * 1000;
}
import { circuitBreaker } from './circuit-breaker.js';
import {
  canPollTwitterMentions,
  formatSocialRuntimeDiagnostics,
  getSocialRuntimeDiagnostics,
  type SocialRuntimeDiagnostics,
} from './social-runtime.js';

// ─── Startup banner ───────────────────────────────────────────────────────────

async function printBanner(): Promise<void> {
  const isDryRun = process.env.SOCIAL_DRY_RUN !== 'false';
  const postInterval = process.env.SOCIAL_POST_INTERVAL_MINUTES ?? '60';
  const mentionIntervalSeconds = Math.round(resolveMentionPollIntervalMs() / 1000);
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
║  Mention monitor: every ${String(mentionIntervalSeconds + ' sec').padEnd(25)} ║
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

function enforceLiveReadiness(diagnostics: SocialRuntimeDiagnostics): void {
  if (diagnostics.dryRun) return;

  const blockers: string[] = [];
  if (!diagnostics.twitter.writeConfigured) blockers.push('twitter write credentials missing');
  if (!diagnostics.twitter.readConfigured) blockers.push('twitter bearer/read credentials missing');
  if (!diagnostics.twitter.identityConfigured) blockers.push('twitter identity missing');
  if (!diagnostics.twitter.dependencyAvailable) blockers.push('twitter-api-v2 dependency missing');

  if (blockers.length > 0) {
    throw new Error(`Live social engine startup blocked: ${blockers.join('; ')}`);
  }
}

// ─── Main export ──────────────────────────────────────────────────────────────

export async function startSocialEngine(): Promise<void> {
  await printBanner();
  const diagnostics = printRuntimeDiagnostics();
  enforceLiveReadiness(diagnostics);

  // 1. Optionally post an initial tweet to verify everything is working.
  // Listener-only launches should set SOCIAL_INITIAL_POST_ON_START=false so
  // enabling live replies never creates an unexpected timeline post.
  if (process.env.SOCIAL_INITIAL_POST_ON_START !== 'false') {
    console.log('[social-engine] Running initial scheduled post...');
    await runScheduledPost().catch((err) => {
      console.error('[social-engine] Initial post failed (non-fatal):', (err as Error).message);
    });
  } else {
    console.log('[social-engine] Initial scheduled post skipped by SOCIAL_INITIAL_POST_ON_START=false');
  }

  // 2. Start the periodic posting scheduler unless this is listener-only.
  if (process.env.SOCIAL_SCHEDULER_ENABLED !== 'false') {
    startScheduler();
  } else {
    console.log('[social-engine] Scheduler disabled by SOCIAL_SCHEDULER_ENABLED=false');
  }

  // 3. Start mention monitoring
  if (canPollTwitterMentions(diagnostics)) {
    startMentionMonitor(resolveMentionPollIntervalMs());
  } else {
    console.warn(
      '[social-engine] Mention monitor disabled — Twitter read path is not fully configured or dependency is missing.',
    );
  }

  console.log('[social-engine] Running. Press Ctrl+C to stop.');
}
