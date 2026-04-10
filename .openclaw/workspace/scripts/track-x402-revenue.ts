#!/usr/bin/env tsx
/**
 * x402 Revenue Tracker
 * Track payments received through x402 endpoints
 */

import { ethers } from 'ethers';
import * as dotenv from 'dotenv';

dotenv.config();

// Configuration
const WALLET_ADDRESS = process.env.WALLET_PRIVATE_KEY 
  ? new ethers.Wallet(process.env.WALLET_PRIVATE_KEY).address
  : '0x23129c0472172D75bEd1e6dd061301796760Ecd9';

const ALCHEMY_API_KEY = process.env.ALCHEMY_API_KEY;
const BASE_RPC_URL = `https://base-mainnet.g.alchemy.com/v2/${ALCHEMY_API_KEY}`;

// USDC contract on Base Mainnet
const USDC_ADDRESS = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';

// x402 endpoint pricing
const ENDPOINT_PRICES = {
  'hub-data': 0.01, // USDC
  'agent-intel': 0.05, // USDC
};

async function trackRevenue(options: { hours?: number; blocks?: number } = {}) {
  try {
    console.log('📊 D0xedDev x402 Revenue Tracker');
    console.log('━'.repeat(60));
    console.log(`📍 Wallet: ${WALLET_ADDRESS}`);
    console.log(`💰 Tracking USDC transfers to wallet`);
    console.log('━'.repeat(60));
    console.log('');

    const provider = new ethers.JsonRpcProvider(BASE_RPC_URL);
    
    // Get current block
    const currentBlock = await provider.getBlockNumber();
    console.log(`📦 Current Block: ${currentBlock}`);

    // Calculate block range (default: last 24 hours, max 10k blocks due to Alchemy limit)
    const hoursToTrack = options.hours || 24;
    const blocksToTrack = options.blocks || Math.min(Math.floor((hoursToTrack * 60 * 60) / 2), 10000); // ~2 sec blocks, max 10k
    const fromBlock = currentBlock - blocksToTrack;

    console.log(`🔍 Scanning blocks ${fromBlock} to ${currentBlock} (~${Math.floor(blocksToTrack * 2 / 3600)}h)`);
    console.log('');

    // USDC Transfer event signature
    const transferTopic = ethers.id('Transfer(address,address,uint256)');
    const addressTopic = ethers.zeroPadValue(WALLET_ADDRESS.toLowerCase(), 32);

    // Query USDC transfer logs
    const logs = await provider.getLogs({
      address: USDC_ADDRESS,
      topics: [transferTopic, null, addressTopic], // Transfers TO our wallet
      fromBlock,
      toBlock: currentBlock,
    });

    console.log(`📝 Found ${logs.length} USDC transfers to wallet`);
    console.log('');

    if (logs.length === 0) {
      console.log('💡 No revenue received in this period.');
      console.log('');
      console.log('━'.repeat(60));
      return { totalRevenue: 0, transfers: [] };
    }

    // Process transfers
    let totalRevenue = 0;
    const transfers = [];

    for (const log of logs) {
      const amount = ethers.formatUnits(log.data, 6); // USDC has 6 decimals
      const amountNum = parseFloat(amount);
      totalRevenue += amountNum;

      // Guess endpoint based on amount
      let endpoint = 'unknown';
      if (amountNum === ENDPOINT_PRICES['hub-data']) {
        endpoint = '/api/hub-data';
      } else if (amountNum === ENDPOINT_PRICES['agent-intel']) {
        endpoint = '/api/agent-intel';
      }

      const block = await provider.getBlock(log.blockNumber);
      const timestamp = block ? new Date(block.timestamp * 1000).toISOString() : 'unknown';

      console.log(`💵 ${amount} USDC - ${endpoint} (Block ${log.blockNumber}, ${timestamp})`);

      transfers.push({
        amount: amountNum,
        endpoint,
        blockNumber: log.blockNumber,
        timestamp,
        txHash: log.transactionHash,
      });
    }

    console.log('');
    console.log('━'.repeat(60));
    console.log(`💰 Total Revenue (${hoursToTrack}h): ${totalRevenue.toFixed(6)} USDC`);
    console.log('━'.repeat(60));

    return { totalRevenue, transfers };
  } catch (error: any) {
    console.error('');
    console.error('❌ Error tracking revenue:');
    console.error(error.message);
    throw error;
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const hours = parseInt(process.argv[2]) || 24;
  trackRevenue({ hours }).catch(() => process.exit(1));
}

export { trackRevenue };
