/**
 * CLI entry point for the D0xedDev Social Engine.
 *
 * Run with:
 *   npx tsx skills/social-engine/scripts/start-social.ts
 */

import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { startSocialEngine } from './social-engine.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../../../.env') });

startSocialEngine().catch(console.error);
