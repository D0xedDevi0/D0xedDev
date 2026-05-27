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

type BoundedRuntimeEnv = Partial<Record<string, string | undefined>>;

function positiveNumber(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function resolveBoundedRuntimeMs(env: BoundedRuntimeEnv = process.env): number | null {
  const explicitMs = positiveNumber(env.SOCIAL_MAX_RUNTIME_MS);
  if (explicitMs !== null) return Math.round(explicitMs);

  const seconds = positiveNumber(env.SOCIAL_MAX_RUNTIME_SECONDS);
  if (seconds !== null) return Math.round(seconds * 1000);

  const minutes = positiveNumber(env.SOCIAL_MAX_RUNTIME_MINUTES);
  if (minutes !== null) return Math.round(minutes * 60 * 1000);

  return null;
}

export function formatBoundedRuntimeDuration(ms: number): string {
  if (ms >= 60 * 1000 && ms % (60 * 1000) === 0) {
    return `${Math.round(ms / (60 * 1000))} minute(s)`;
  }
  return `${Math.round(ms / 1000)} second(s)`;
}

function installBoundedRuntimeStop(): void {
  const maxRuntimeMs = resolveBoundedRuntimeMs();
  if (maxRuntimeMs === null) return;

  const timer = setTimeout(() => {
    console.log(
      `[social-engine] Bounded runtime reached (${formatBoundedRuntimeDuration(maxRuntimeMs)}); stopping process.`,
    );
    process.exit(0);
  }, maxRuntimeMs);

  if (process.env.SOCIAL_TIMER_UNREF === 'true' && timer.unref) timer.unref();
  console.log(
    `[social-engine] Bounded runtime guard armed for ${formatBoundedRuntimeDuration(maxRuntimeMs)} via SOCIAL_MAX_RUNTIME_MS/SOCIAL_MAX_RUNTIME_SECONDS/SOCIAL_MAX_RUNTIME_MINUTES.`,
  );
}
import { circuitBreaker } from './circuit-breaker.js';
import {
  canPollTwitterMentions,
  canStartListenerOnly,
  canStartLivePosting,
  formatSocialRuntimeDiagnostics,
  getSocialRuntimeDiagnostics,
  type SocialRuntimeDiagnostics,
} from './social-runtime.js';
import { getDefaultTrustedHandles } from './based-nukem-screener.js';

// ─── Startup banner ───────────────────────────────────────────────────────────

async function printBanner(): Promise<void> {
  const isDryRun = process.env.SOCIAL_DRY_RUN !== 'false';
  const listenerOnly = process.env.SOCIAL_LISTENER_ONLY === 'true';
  const postInterval = process.env.SOCIAL_POST_INTERVAL_MINUTES ?? '60';
  const mentionIntervalSeconds = Math.round(resolveMentionPollIntervalMs() / 1000);
  const mode = isDryRun
    ? 'DRY RUN (no real posts)'
    : listenerOnly
      ? 'LIVE LISTENER ONLY (no posts)'
      : '🔴 LIVE POSTING';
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

  const listenerOnly = process.env.SOCIAL_LISTENER_ONLY === 'true';
  const ready = listenerOnly
    ? canStartListenerOnly(diagnostics)
    : canStartLivePosting(diagnostics);
  if (ready) return;

  const blockers: string[] = [];
  if (!diagnostics.twitter.readConfigured) blockers.push('twitter bearer/read credentials missing');
  if (!diagnostics.twitter.identityConfigured) blockers.push('twitter identity missing');
  if (!diagnostics.twitter.dependencyAvailable) blockers.push('twitter-api-v2 dependency missing');
  if (!listenerOnly && !diagnostics.twitter.writeConfigured) blockers.push('twitter write credentials missing');

  const mode = listenerOnly ? 'listener-only social engine' : 'live social posting';
  throw new Error(`Live ${mode} startup blocked: ${blockers.join('; ')}`);
}

function mergeTrustedHandlesForNukem(): void {
  const existing = (process.env.SOCIAL_TRUSTED_HANDLES ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  const merged = Array.from(new Set([...existing, ...getDefaultTrustedHandles()]));
  process.env.SOCIAL_TRUSTED_HANDLES = merged.join(',');
}

// ─── Main export ──────────────────────────────────────────────────────────────

export async function startSocialEngine(): Promise<void> {
  mergeTrustedHandlesForNukem();
  installBoundedRuntimeStop();
  await printBanner();
  const diagnostics = printRuntimeDiagnostics();
  enforceLiveReadiness(diagnostics);

  const listenerOnly = process.env.SOCIAL_LISTENER_ONLY === 'true';

  // 1. Optionally post an initial tweet to verify everything is working.
  // Listener-only is a hard no-post mode: it may read mentions but must never
  // create timeline posts, scheduled posts, or auto-replies by itself.
  if (!listenerOnly && process.env.SOCIAL_INITIAL_POST_ON_START !== 'false') {
    console.log('[social-engine] Running initial scheduled post...');
    await runScheduledPost().catch((err) => {
      console.error('[social-engine] Initial post failed (non-fatal):', (err as Error).message);
    });
  } else if (listenerOnly) {
    console.log('[social-engine] Initial scheduled post skipped by SOCIAL_LISTENER_ONLY=true');
  } else {
    console.log('[social-engine] Initial scheduled post skipped by SOCIAL_INITIAL_POST_ON_START=false');
  }

  // 2. Start the periodic posting scheduler unless this is listener-only.
  if (listenerOnly) {
    console.log('[social-engine] Scheduler disabled by SOCIAL_LISTENER_ONLY=true');
  } else if (process.env.SOCIAL_SCHEDULER_ENABLED !== 'false') {
    startScheduler();
  } else {
    console.log('[social-engine] Scheduler disabled by SOCIAL_SCHEDULER_ENABLED=false');
  }

  // 3. Start mention monitoring. In listener-only mode the mention monitor
  // reads and logs/escalates mentions but must not auto-post replies.
  if (canPollTwitterMentions(diagnostics)) {
    startMentionMonitor(resolveMentionPollIntervalMs());
  } else {
    console.warn(
      '[social-engine] Mention monitor disabled — Twitter read path is not fully configured or dependency is missing.',
    );
  }

  console.log('[social-engine] Running. Press Ctrl+C to stop.');
}
