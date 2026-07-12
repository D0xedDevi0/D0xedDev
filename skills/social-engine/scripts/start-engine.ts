/**
 * Social Engine — CLI Entry Point
 * Usage: npx tsx skills/social-engine/scripts/start-engine.ts
 */

import { loadRuntimeEnv } from './env-loader.js';
import { startSocialEngine } from './social-engine.js';
import {
  acquireSocialWriterLock,
  waitForSocialShutdownSignal,
} from './social-writer-lock.js';

loadRuntimeEnv();

(async () => {
  const writerLock = await acquireSocialWriterLock();
  try {
    await startSocialEngine();
    const signal = await waitForSocialShutdownSignal();
    console.log(`[social-engine] Received ${signal}; releasing social writer lock.`);
  } catch (err) {
    console.error('[social-engine] Fatal error:', err);
    process.exitCode = 1;
  } finally {
    await writerLock.release();
  }
})().catch((err) => {
  console.error('[social-engine] Startup error:', err);
  process.exitCode = 1;
});
