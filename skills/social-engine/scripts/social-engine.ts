/**
 * Social Engine — Orchestrator
 * Ties together the scheduler, mention monitor, and safety controls.
 * Mirrors the trading-engine.ts pattern.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startScheduler, runScheduledPost } from './scheduler.js';
import { startMentionMonitor } from './mention-monitor.js';
import { killSwitch } from './kill-switch.js';

function resolveMentionPollIntervalMs(): number {
  const seconds = Number(process.env.SOCIAL_MENTION_POLL_SECONDS ?? 300);
  const safeSeconds = Number.isFinite(seconds) && seconds > 0 ? seconds : 300;
  return safeSeconds * 1000;
}

type BoundedRuntimeEnv = Partial<Record<string, string | undefined>>;

const DATA_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../data');
const LIVE_WINDOW_RECEIPTS_PATH = resolve(DATA_DIR, 'live-window-receipts.json');

type SocialLiveWindowEvent = 'started' | 'bounded_runtime_reached';

interface SocialLiveWindowReceipt {
  kind: 'social_live_window_receipt';
  event: SocialLiveWindowEvent;
  generatedAt: string;
  source: 'social-engine';
  mode: 'dry-run' | 'live' | 'listener-only';
  window: {
    startedAt: string;
    maxRuntimeMs: number | null;
    maxRuntimeMinutes: number | null;
    selfStopConfigured: boolean;
  };
  sideEffects: {
    livePostingEnabled: boolean;
    safeOnlyReplies: boolean;
    backlogRepliesEnabled: boolean;
    visualEngineEnabled: boolean;
  };
}

function loadLiveWindowReceipts(): SocialLiveWindowReceipt[] {
  if (!existsSync(LIVE_WINDOW_RECEIPTS_PATH)) return [];
  try {
    const raw = JSON.parse(readFileSync(LIVE_WINDOW_RECEIPTS_PATH, 'utf-8')) as unknown;
    const values = Array.isArray(raw)
      ? raw
      : raw && typeof raw === 'object' && Array.isArray((raw as { receipts?: unknown }).receipts)
        ? (raw as { receipts: unknown[] }).receipts
        : [];
    return values.filter(
      (value): value is SocialLiveWindowReceipt =>
        Boolean(value) &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        (value as { kind?: unknown }).kind === 'social_live_window_receipt',
    );
  } catch {
    return [];
  }
}

function persistLiveWindowReceipt(receipt: SocialLiveWindowReceipt): void {
  const receipts = [receipt, ...loadLiveWindowReceipts()].slice(0, 100);
  writeFileSync(
    LIVE_WINDOW_RECEIPTS_PATH,
    JSON.stringify({ updatedAt: receipt.generatedAt, receipts }, null, 2),
  );
}

function currentLiveWindowMode(): SocialLiveWindowReceipt['mode'] {
  if (process.env.SOCIAL_DRY_RUN !== 'false') return 'dry-run';
  if (process.env.SOCIAL_LISTENER_ONLY === 'true') return 'listener-only';
  return 'live';
}

function buildLiveWindowReceipt(event: SocialLiveWindowEvent, startedAt: string): SocialLiveWindowReceipt {
  const maxRuntimeMs = resolveBoundedRuntimeMs();
  return {
    kind: 'social_live_window_receipt',
    event,
    generatedAt: new Date().toISOString(),
    source: 'social-engine',
    mode: currentLiveWindowMode(),
    window: {
      startedAt,
      maxRuntimeMs,
      maxRuntimeMinutes: maxRuntimeMs === null ? null : Math.round(maxRuntimeMs / (60 * 1000)),
      selfStopConfigured: maxRuntimeMs !== null,
    },
    sideEffects: {
      livePostingEnabled: process.env.SOCIAL_DRY_RUN === 'false' && process.env.SOCIAL_LISTENER_ONLY !== 'true',
      safeOnlyReplies: process.env.SOCIAL_AUTO_REPLY_TIER === 'safe_only',
      backlogRepliesEnabled: process.env.SOCIAL_REPLY_TO_EXISTING_BACKLOG === 'true',
      visualEngineEnabled: process.env.VISUAL_ENGINE_ENABLED === 'true',
    },
  };
}

export function recordLiveWindowReceipt(event: SocialLiveWindowEvent, startedAt = new Date().toISOString()): SocialLiveWindowReceipt {
  const receipt = buildLiveWindowReceipt(event, startedAt);
  persistLiveWindowReceipt(receipt);
  return receipt;
}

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

function installBoundedRuntimeStop(startedAt: string): void {
  const maxRuntimeMs = resolveBoundedRuntimeMs();
  if (maxRuntimeMs === null) return;

  const timer = setTimeout(() => {
    recordLiveWindowReceipt('bounded_runtime_reached', startedAt);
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
  const startedAt = new Date().toISOString();
  mergeTrustedHandlesForNukem();
  recordLiveWindowReceipt('started', startedAt);
  installBoundedRuntimeStop(startedAt);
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
