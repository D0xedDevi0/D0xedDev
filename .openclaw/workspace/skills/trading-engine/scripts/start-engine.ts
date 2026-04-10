/**
 * CLI entry point for the D0xedDev Trading Engine.
 *
 * Run with:
 *   npx tsx skills/trading-engine/scripts/start-engine.ts
 */

import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { startTradingEngine } from './trading-engine.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../../../.env') });

startTradingEngine().catch(console.error);
