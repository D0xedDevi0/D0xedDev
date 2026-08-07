#!/usr/bin/env node
/**
 * DEVIO Fee Claimer Cron Job
 * 
 * Automatically claims accumulated trading fees from Bankr.
 * Run this via cron every 24 hours to maximize revenue capture.
 * 
 * Usage:
 *   npx tsx scripts/claim-devio-fees.ts
 * 
 * Environment Variables:
 *   BANKR_PRIVATE_KEY - Your Bankr wallet private key
 *   DEVIO_TOKEN_ADDRESS - Optional: specific token to claim
 */

import { execSync } from 'child_process';

// Configuration
const CONFIG = {
  private_key: process.env.BANKR_PRIVATE_KEY,
  token_address: process.env.DEVIO_TOKEN_ADDRESS || null,
  rpc_url: process.env.BASE_RPC_URL || 'https://mainnet.base.org',
  frequency: '24h',
  auto_claim: true
};

// Colors
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  red: '\x1b[31m'
};

function log(message, color = 'blue') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function error(msg) {
  console.error(`${colors.red}❌ ${msg}${colors.reset}`);
}

function success(msg) {
  console.log(`${colors.green}✅ ${msg}${colors.reset}`);
}

function info(msg) {
  console.log(`${colors.yellow}ℹ️  ${msg}${colors.reset}`);
}

function checkPrivateKey() {
  if (!CONFIG.private_key) {
    error('BANKR_PRIVATE_KEY environment variable not set');
    return false;
  }
  return true;
}

function getFees() {
  try {
    log('\n📊 Checking accumulated fees...\n');
    
    const cmd = `npx @bankr/cli fees --json`;
    const output = execSync(cmd, { encoding: 'utf-8' });
    const fees = JSON.parse(output);
    
    log('Current Fee Status:');
    log(`  Total Earned: ${fees.totalEarned || 'N/A'}`);
    log(`  Claimable: ${fees.claimable || 'N/A'}`);
    log(`  Claimed Today: ${fees.claimedToday || 'N/A'}`);
    
    return fees;
  } catch (e) {
    error(`Failed to fetch fees: ${e.message}`);
    return null;
  }
}

function claimFees() {
  try {
    log('\n💰 Claiming accumulated fees...\n');
    
    let cmd = `npx @bankr/cli fees claim-wallet`;
    
    if (CONFIG.token_address) {
      cmd += ` ${CONFIG.token_address}`;
    }
    
    if (CONFIG.auto_claim) {
      cmd += ' --all --yes';
    }
    
    const output = execSync(cmd, { encoding: 'utf-8' });
    
    success('Fees claimed successfully!');
    log(output);
    
    return true;
  } catch (e) {
    error(`Failed to claim fees: ${e.message}`);
    return false;
  }
}

function displayCronSetup() {
  log('\n🔧 Cron Setup Instructions:', 'yellow');
  log('Add to your crontab (crontab -e):');
  log('');
  log('  # DEVIO Fee Claimer - runs every 24 hours at 00:00 UTC');
  log('  0 0 * * * BANKR_PRIVATE_KEY=0x... npx tsx scripts/claim-devio-fees.ts >> /var/log/devio-fees.log 2>&1');
  log('');
  log('Or for testing:');
  log('  BANKR_PRIVATE_KEY=0x... npx tsx scripts/claim-devio-fees.ts');
}

// Main execution
async function main() {
  log('DEVIO Fee Claimer', 'bold');
  log('==================\n');
  
  if (!checkPrivateKey()) process.exit(1);
  
  // Get current fee status
  const fees = getFees();
  
  if (!fees) {
    error('Could not retrieve fee information');
    process.exit(1);
  }
  
  // Check if there are claimable fees
  if (fees.claimable && parseFloat(fees.claimable.replace(/[^0-9.-]/g, '')) > 0) {
    claimFees();
  } else {
    info('No claimable fees at this time');
  }
  
  // Display cron setup instructions
  displayCronSetup();
}

main().catch(error);