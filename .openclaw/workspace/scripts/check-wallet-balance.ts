#!/usr/bin/env tsx
/**
 * Wallet Balance Checker
 * Check ETH and USDC balance on Base Mainnet
 */

import { ethers } from 'ethers';
import * as dotenv from 'dotenv';

dotenv.config();

// Configuration
const WALLET_ADDRESS = process.env.WALLET_PRIVATE_KEY 
  ? new ethers.Wallet(process.env.WALLET_PRIVATE_KEY).address
  : '0x23129c0472172D75bEd1e6dd061301796760Ecd9'; // Fallback to known address

const ALCHEMY_API_KEY = process.env.ALCHEMY_API_KEY;
const BASE_RPC_URL = `https://base-mainnet.g.alchemy.com/v2/${ALCHEMY_API_KEY}`;

// USDC contract on Base Mainnet
const USDC_ADDRESS = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const USDC_ABI = [
  'function balanceOf(address account) view returns (uint256)',
  'function decimals() view returns (uint8)',
];

async function checkBalance() {
  try {
    console.log('💰 D0xedDev Wallet Balance Check');
    console.log('━'.repeat(60));
    console.log(`📍 Wallet: ${WALLET_ADDRESS}`);
    console.log(`🔗 Network: Base Mainnet`);
    console.log('━'.repeat(60));
    console.log('');

    // Initialize provider
    const provider = new ethers.JsonRpcProvider(BASE_RPC_URL);

    // Check ETH balance
    const ethBalanceWei = await provider.getBalance(WALLET_ADDRESS);
    const ethBalance = ethers.formatEther(ethBalanceWei);
    console.log(`⚡ ETH Balance: ${ethBalance} ETH`);

    // Check USDC balance
    const usdcContract = new ethers.Contract(USDC_ADDRESS, USDC_ABI, provider);
    const usdcBalanceRaw = await usdcContract.balanceOf(WALLET_ADDRESS);
    const decimals = await usdcContract.decimals();
    const usdcBalance = ethers.formatUnits(usdcBalanceRaw, decimals);
    console.log(`💵 USDC Balance: ${usdcBalance} USDC`);

    console.log('');
    console.log('━'.repeat(60));
    console.log('✅ Balance check complete!');

    // Return balances for programmatic use
    return {
      wallet: WALLET_ADDRESS,
      eth: ethBalance,
      usdc: usdcBalance,
      ethWei: ethBalanceWei.toString(),
      usdcRaw: usdcBalanceRaw.toString(),
    };
  } catch (error: any) {
    console.error('');
    console.error('❌ Error checking balance:');
    console.error(error.message);
    throw error;
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  checkBalance().catch(() => process.exit(1));
}

export { checkBalance };
