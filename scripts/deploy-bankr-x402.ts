#!/usr/bin/env node
/**
 * Bankr x402 Deployment Script
 * 
 * This script deploys D0XEDDEV's premium endpoints to Bankr x402 Cloud.
 * 
 * Usage:
 *   npx tsx scripts/deploy-bankr-x402.ts
 * 
 * Prerequisites:
 *   1. Bankr CLI installed: npm install -g @bankr/cli
 *   2. Bankr API key configured
 *   3. USDC on Base network for deployment
 */

import { execSync } from 'child_process';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';

// Configuration
const CONFIG = {
  endpoints: [
    {
      name: 'devio-agent-intel',
      description: 'Deep agent behavior analysis and recommendations',
      price: '0.05',
      token: 'USDC',
      method: 'GET',
      path: '/api/agent-intel',
      handler: './handlers/bankr-handlers.ts'
    },
    {
      name: 'devio-trading-signals',
      description: 'Real-time trading signals and market analysis',
      price: '0.02',
      token: 'USDC',
      method: 'GET',
      path: '/api/trading/signals',
      handler: './handlers/bankr-handlers.ts'
    },
    {
      name: 'devio-scam-score',
      description: 'ML-powered scam detection for tokens',
      price: '0.01',
      token: 'USDC',
      method: 'POST',
      path: '/api/scam-score',
      handler: './handlers/bankr-handlers.ts'
    },
    {
      name: 'devio-social-generate',
      description: 'On-demand social media content generation',
      price: '0.05',
      token: 'USDC',
      method: 'GET',
      path: '/api/social/generate',
      handler: './handlers/bankr-handlers.ts'
    },
    {
      name: 'devio-agent-directory',
      description: 'Premium agent directory with private stats',
      price: '0.03',
      token: 'USDC',
      method: 'GET',
      path: '/api/agents/directory/premium',
      handler: './handlers/bankr-handlers.ts'
    }
  ],
  chain: 'base',
  token: 'USDC'
};

// Colors for console output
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

function error(message) {
  console.error(`${colors.red}❌ ${message}${colors.reset}`);
}

function success(message) {
  console.log(`${colors.green}✅ ${message}${colors.reset}`);
}

function checkBankrCLI() {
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

function createHandlerFile(endpoint) {
  const handlerPath = join(process.cwd(), endpoint.handler);
  
  if (!existsSync(handlerPath)) {
    // Create the handler file
    const handlerContent = `export default async function handler(req, res) {
  // ${endpoint.description}
  const { query, body } = req;
  
  // Your implementation here
  return res.json({
    success: true,
    data: { message: 'Handler for ${endpoint.name}' },
    metadata: {
      endpoint: '${endpoint.name}',
      method: '${endpoint.method}',
      price: '${endpoint.price} ${endpoint.token}'
    }
  });
};`;
    
    writeFileSync(handlerPath, handlerContent);
    log(`Created handler: ${handlerPath}`);
  }
}

function deployEndpoint(endpoint) {
  log(`\nDeploying: ${endpoint.name}`);
  log(`  Description: ${endpoint.description}`);
  log(`  Price: ${endpoint.price} ${endpoint.token}`);
  log(`  Method: ${endpoint.method} ${endpoint.path}`);

  try {
    // Create the handler if it doesn't exist
    createHandlerFile(endpoint);

    // Deploy to Bankr x402 Cloud
    const cmd = `npx @bankr/cli x402 create \\
      --name "${endpoint.name}" \\
      --price "${endpoint.price}" \\
      --token "${endpoint.token}" \\
      --chain ${CONFIG.chain} \\
      --handler "${endpoint.handler}" \\
      --description "${endpoint.description}"`;

    const result = execSync(cmd, { encoding: 'utf-8', stdio: 'pipe' });
    
    log(`  ✓ Deployed successfully`);
    log(`  URL: https://x402.bankr.bot/${process.env.BANKR_WALLET}/${endpoint.name}`);
    
    return true;
  } catch (e) {
    error(`  ✗ Failed to deploy: ${e.message}`);
    return false;
  }
}

function generateDeploymentReport(deployments) {
  const report = {
    timestamp: new Date().toISOString(),
    deployments,
    summary: {
      total: deployments.length,
      successful: deployments.filter(d => d.success).length,
      failed: deployments.filter(d => !d.success).length
    }
  };

  const reportPath = join(process.cwd(), 'deployments/bankr-x402-report.json');
  const dir = join(process.cwd(), 'deployments');
  
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  
  writeFileSync(reportPath, JSON.stringify(report, null, 2));
  log(`\nDeployment report saved to: ${reportPath}`);
}

// Main deployment script
async function main() {
  log('🚀 Starting Bankr x402 Deployment', 'green');
  log('=====================================\n');

  // Pre-flight checks
  if (!checkBankrCLI()) process.exit(1);
  if (!checkAuth()) process.exit(1);

  log('\n📋 Deployment Configuration:');
  log(`  Chain: ${CONFIG.chain}`);
  log(`  Token: ${CONFIG.token}`);
  log(`  Endpoints: ${CONFIG.endpoints.length}\n`);

  // Deploy each endpoint
  const deployments = [];
  
  for (const endpoint of CONFIG.endpoints) {
    const success = deployEndpoint(endpoint);
    deployments.push({
      name: endpoint.name,
      path: endpoint.path,
      price: endpoint.price,
      success
    });
  }

  // Generate report
  generateDeploymentReport(deployments);

  // Summary
  log('\n📊 Deployment Summary:', 'yellow');
  log(`  Total: ${CONFIG.endpoints.length}`);
  log(`  Successful: ${deployments.filter(d => d.success).length}`, 'green');
  log(`  Failed: ${deployments.filter(d => !d.success).length}`, 'red');

  if (deployments.every(d => d.success)) {
    success('\n✨ All endpoints deployed successfully!');
    log('\nNext steps:');
    log('  1. Fund your Bankr wallet with USDC');
    log('  2. Test endpoints with: npx @bankr/cli x402 pay <url>');
    log('  3. Configure fee recipient for revenue');
    log('  4. Set up cron job for fee claiming\n');
  } else {
    error('\n⚠️ Some deployments failed. Check the report for details.');
    process.exit(1);
  }
}

main().catch(error);