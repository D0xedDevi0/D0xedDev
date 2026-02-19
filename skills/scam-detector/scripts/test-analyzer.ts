/**
 * Scam Detector — CLI Test Runner
 *
 * Usage:
 *   npx tsx skills/scam-detector/scripts/test-analyzer.ts <tokenAddress>
 *
 * Optional env vars:
 *   BASE_RPC_URL   — Alchemy or other Base RPC endpoint
 */

import { analyzeToken } from './onchain-analyzer.js';

async function main() {
  const tokenAddress = process.argv[2];

  if (!tokenAddress) {
    console.error('Usage: npx tsx skills/scam-detector/scripts/test-analyzer.ts <tokenAddress>');
    process.exit(1);
  }

  console.log(`\n🚀 Running scam analysis on: ${tokenAddress}\n`);

  const profile = await analyzeToken(tokenAddress);

  console.log('\n══════════════════════════════════════════════');
  console.log('📊 Full Risk Profile (JSON)');
  console.log('══════════════════════════════════════════════');
  console.log(JSON.stringify(profile, null, 2));

  console.log('\n══════════════════════════════════════════════');
  console.log('📝 Human-Readable Risk Summary');
  console.log('══════════════════════════════════════════════');
  console.log(`Token    : ${profile.tokenAddress}`);
  console.log(`Score    : ${profile.safetyScore}/100`);
  console.log(`Risk     : ${profile.riskLevel}`);
  console.log(`Action   : ${profile.recommendation}`);
  console.log(`Analyzed : ${profile.analyzedAt}`);

  if (profile.warnings.length > 0) {
    console.log('\n⚠️  Warnings:');
    profile.warnings.forEach((w) => console.log(`  ${w}`));
  } else {
    console.log('\n✅ No risk flags detected.');
  }

  console.log('══════════════════════════════════════════════\n');
}

main().catch((err) => {
  console.error('❌ Analysis failed:', err.message);
  process.exit(1);
});
