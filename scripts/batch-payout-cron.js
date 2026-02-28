#!/usr/bin/env node
/**
 * scripts/batch-payout-cron.js
 * Daily batch payout job — runs at 2 AM via PM2 cron.
 *
 * Processes all pending agent commission payouts that were queued because:
 *   - The commission was below the real-time dust threshold, OR
 *   - An immediate transfer failed (gas error, RPC outage, etc.)
 *
 * Usage:
 *   node scripts/batch-payout-cron.js
 *   # or via PM2:
 *   pm2 start ecosystem.config.js --only batch-payout-job
 */

import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { config } from 'dotenv';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../.env') });

// Import after dotenv so env vars are available for prisma / ethers
import { batchProcessPayouts } from '../devio-x402-server/lib/agent-payout.js';

async function main() {
  console.log(`\n════════════════════════════════════════`);
  console.log(`🔄 Agent Batch Payout Job — ${new Date().toISOString()}`);
  console.log(`════════════════════════════════════════`);

  try {
    const result = await batchProcessPayouts();

    console.log(`\n📊 Results:`);
    console.log(`   Total queued : ${result.total}`);
    console.log(`   Processed    : ${result.processed}`);
    console.log(`   Failed       : ${result.failed}`);

    if (result.failed > 0) {
      console.warn(`⚠️  ${result.failed} payout(s) failed. Check logs above for details.`);
      process.exit(1);
    }

    console.log(`\n✅ Batch payout job complete.`);
    process.exit(0);
  } catch (err) {
    console.error(`❌ Batch payout job crashed:`, err);
    process.exit(1);
  }
}

main();
