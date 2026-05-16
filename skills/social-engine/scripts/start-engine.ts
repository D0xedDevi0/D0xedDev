/**
 * Social Engine — CLI Entry Point
 * Usage: npx tsx skills/social-engine/scripts/start-engine.ts
 */

import { loadRuntimeEnv } from './env-loader.js';
import { startSocialEngine } from './social-engine.js';

loadRuntimeEnv();

(async () => {
  try {
    await startSocialEngine();
  } catch (err) {
    console.error('[social-engine] Fatal error:', err);
    process.exit(1);
  }
})();
