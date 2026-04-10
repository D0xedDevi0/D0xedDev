/**
 * Social Engine Orchestrator
 */

import { pollMentions } from './mention-monitor.js';
import { pollFarcasterMentions } from './farcaster-monitor.js';
import { runScheduledPost } from './scheduler.js';
import { huntForAlpha } from './alpha-hunter.js';

function isDryRun(): boolean {
  return process.env.SOCIAL_DRY_RUN !== 'false';
}

function printBanner() {
  console.log('\n╔════════════════════════════════════════════════╗');
  console.log('║     D0xedDev Social Engine v1.0.0              ║');
  console.log('║     Twitter/X — Devio Persona                  ║');
  console.log('╠════════════════════════════════════════════════╣');
  console.log(`║  Mode: ${isDryRun() ? 'DRY RUN (no real posts)' : 'LIVE (broadcasting)'}${' '.repeat(29 - (isDryRun() ? 24 : 20))}║`);
  console.log('║  Post interval: 60 min                         ║');
  console.log('║  Mention monitor: every 5 min                  ║');
  console.log('╚════════════════════════════════════════════════╝');
}

function startScheduler() {
  const POST_INTERVAL_MS = 60 * 60 * 1000; // 60 mins
  console.log(`[scheduler] Starting — posting every ${POST_INTERVAL_MS / 60000} minute(s)`);
  
  setInterval(async () => {
    try {
      await runScheduledPost();
    } catch (err: any) {
      console.error('[scheduler] Failed scheduled post:', err.message || err);
    }
  }, POST_INTERVAL_MS);
}

function startAlphaHunter() {
  const POLL_INTERVAL_MS = 45 * 60 * 1000; // 45 mins
  console.log(`[alpha-hunter] Starting — scanning every ${POLL_INTERVAL_MS / 60000} mins`);

  setInterval(async () => {
    try {
      await huntForAlpha();
    } catch (err: any) {
      console.error('[alpha-hunter] Polling failed:', err.message || err);
    }
  }, POLL_INTERVAL_MS);
}

function startFarcasterMonitor() {
  const POLL_INTERVAL_MS = 10 * 60 * 1000; // 10 mins
  console.log(`[fc-monitor] Starting — polling every ${POLL_INTERVAL_MS / 60000} mins`);

  setInterval(async () => {
    try {
      await pollFarcasterMentions();
    } catch (err: any) {
      console.error('[fc-monitor] Polling failed:', err.message || err);
    }
  }, POLL_INTERVAL_MS);
}

function startMentionMonitor() {
  const POLL_INTERVAL_MS = 5 * 60 * 1000; // 5 mins
  console.log(`[mention-monitor] Starting — polling every ${POLL_INTERVAL_MS / 1000}s`);

  setInterval(async () => {
    try {
      await pollMentions();
    } catch (err: any) {
      console.error('[mention-monitor] Polling failed:', err.message || err);
    }
  }, POLL_INTERVAL_MS);
}

export async function startSocialEngine(): Promise<void> {
  printBanner();

  // 1. Post an initial tweet to verify everything is working
  console.log('[social-engine] Running initial scheduled post...');
  await runScheduledPost().catch((err: any) => {
    console.error('[social-engine] Initial post failed (non-fatal):', err.message || err);
  });

  // 2. Start the periodic posting scheduler
  startScheduler();

  // 3. Start mention monitoring
  startMentionMonitor();

  // 4. Start proactive alpha hunting
  startAlphaHunter();

  // 5. Start Farcaster mention monitor
  // startFarcasterMonitor(); // Disabled: Neynar free tier requires upgrade for /notifications endpoint

  console.log('[social-engine] Running. Press Ctrl+C to stop.');
}
