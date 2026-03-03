/**
 * Social Engine — CLI Entry Point
 * Usage: npx tsx skills/social-engine/scripts/start-engine.ts
 */

import 'dotenv/config';
import { startSocialEngine } from './social-engine.js';

(async () => {
  try {
    await startSocialEngine();
  } catch (err) {
    console.error('[social-engine] Fatal error:', err);
    process.exit(1);
  }
})();
