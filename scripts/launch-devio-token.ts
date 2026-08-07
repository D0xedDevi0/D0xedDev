#!/usr/bin/env node
/**
 * Bankr Token Launch Script for DEVIO
 * 
 * This script launches the DEVIO token on Base via Bankr CLI.
 * 
 * Usage:
 *   npx tsx scripts/launch-devio-token.ts
 * 
 * Prerequisites:
 *   1. Bankr CLI installed: npm install -g @bankr/cli
 *   2. Bankr API key configured
 *   3. Terms of service accepted
 */

import { execSync } from 'child_process';

// DEVIO Token Configuration
const TOKEN_CONFIG = {
  name: 'Devio Agent Hub',
  symbol: 'DEVIO',
  chain: 'base',
  description: 'Utility token for the Devio Agent Hub ecosystem on Base',
  website: 'https://d0xeddev.com',
  image: 'https://d0xeddev.com/logo.png',
  tweet: 'https://twitter.com/0xDeployer/status/1234567890', // Update with actual tweet
  feeRecipient: process.env.DEVIO_FEE_RECIPIENT || '0xYourMultisigAddress',
  feeType: 'wallet',
  simulate: process.env.SIMULATE === 'true'
};

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  red: '\x1b[31m',
  bold: '\x1b[1m'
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

function checkPrerequisites() {
  try {
    const version = execSync('npx @bankr/cli --version', { encoding: 'utf-8' }).trim();
    log(`Bankr CLI version: ${version}`);
    return true;
  } catch (e) {
    error('Bankr CLI not found. Install with: npm install -g @bankr/cli');
    return false;
  }
}

function checkAuth() {
  try {
    const whoami = execSync('npx @bankr/cli whoami', { encoding: 'utf-8' });
    log('Bankr authentication verified');
    return true;
  } catch (e) {
    error('Bankr not authenticated. Run: npx @bankr/cli login');
    return false;
  }
}

function buildLaunchCommand() {
  const cmdParts = [
    'npx @bankr/cli launch',
    `--name "${TOKEN_CONFIG.name}"`,
    `--symbol "${TOKEN_CONFIG.symbol}"`,
    `--chain ${TOKEN_CONFIG.chain}`,
    `--image "${TOKEN_CONFIG.image}"`,
    `--website "${TOKEN_CONFIG.website}"`,
    `--tweet "${TOKEN_CONFIG.tweet}"`,
    `--fee "${TOKEN_CONFIG.feeRecipient}"`,
    `--fee-type ${TOKEN_CONFIG.feeType}`,
    '-y'
  ];

  if (TOKEN_CONFIG.simulate) {
    cmdParts.push('--simulate');
  }

  return cmdParts.join(' \\');
}

function launchToken() {
  log('\n🚀 Launching DEVIO Token', 'green');
  log('=====================================\n');

  log('Token Configuration:');
  log(`  Name: ${TOKEN_CONFIG.name}`);
  log(`  Symbol: ${TOKEN_CONFIG.symbol}`);
  log(`  Chain: ${TOKEN_CONFIG.chain}`);
  log(`  Fee Recipient: ${TOKEN_CONFIG.feeRecipient}`);
  log(`  Fee Type: ${TOKEN_CONFIG.feeType}`);
  log(`  Simulate: ${TOKEN_CONFIG.simulate}\n`);

  try {
    const cmd = buildLaunchCommand();
    log('Executing launch command...\n');
    
    const output = execSync(cmd, { encoding: 'utf-8', stdio: 'pipe' });
    
    success('Token launched successfully!');
    log('\n📋 Token Details:');
    log('  Token Address: Check Bankr dashboard at bankr.bot');
    log('  Chain: Base');
    log('  Fee Structure: 0.7% on trades (95% to creator)');
    
    if (TOKEN_CONFIG.simulate) {
      info('This was a simulation. Remove SIMULATE=true to actually launch.');
    }
    
    return true;
  } catch (e) {
    error(`Launch failed: ${e.message}`);
    return false;
  }
}

function displayNextSteps() {
  log('\n📊 Next Steps:', 'yellow');
  log('  1. Verify token on Bankr dashboard');
  log('  2. Fund your wallet with USDC for gas');
  log('  3. Set up fee claiming: npx @bankr/cli fees claim-wallet --all');
  log('  4. Configure revenue distribution to multisig');
  log('  5. Monitor trading fees in the Bankr dashboard\n');
  
  log('💰 Revenue Model:', 'blue');
  log('  - 0.7% trading fee on Base');
  log('  - 95% of fees go to your wallet');
  log('  - Fees can be claimed anytime via CLI');
  log('  - Consider setting up auto-buyback for DEVIO\n');
}

// Main execution
async function main() {
  log('DEVIO Token Launch Script', 'bold');
  log('============================\n');

  if (!checkPrerequisites()) process.exit(1);
  if (!checkAuth()) process.exit(1);

  const success = launchToken();
  
  if (success) {
    displayNextSteps();
  } else {
    process.exit(1);
  }
}

main().catch(error);