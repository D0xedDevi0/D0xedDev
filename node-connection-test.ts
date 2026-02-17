#!/usr/bin/env node
/**
 * CDP Node Connection Test
 * Validates BASE USDC contract address and RPC connection
 * Adapted from Scott McIntoshi's diagnostic script
 */

import { ethers } from 'ethers';
import * as dotenv from 'dotenv';

dotenv.config();

// Use the exact key name from Scott's script for consistency
const CDP_RPC_KEY = process.env.CDP_RPC_KEY;

const BASE_USDC_OLD = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const BASE_USDC_NEW = '0x833589fcd6edb6e08f4c7c32d4f71b1566da3ded';
const TEST_ADDRESS = '0xd8da6bf26964af9d7eed9e03e53415d37aa96045'; // vitalik.eth

async function main() {
    console.log('--- 🧪 baseLINE CDP Node Connection Test ---');

    if (!CDP_RPC_KEY) {
        console.error('❌ Error: CDP_RPC_KEY not set in .env');
        process.exit(1);
    }

    console.log(`📍 RPC Endpoint: ${CDP_RPC_KEY.substring(0, 50)}...`);
    const provider = new ethers.JsonRpcProvider(CDP_RPC_KEY);

    try {
        // Test 1: Network connectivity
        console.log('\nTest 1: Checking network connectivity...');
        const network = await provider.getNetwork();
        console.log(`✅ Chain ID: ${network.chainId} (${network.chainId === 8453n ? 'Base Mainnet' : 'Unknown'})`);

        // Test 2: ETH balance
        console.log('\nTest 2: Checking ETH balance for vitalik.eth...');
        const ethBalance = await provider.getBalance(TEST_ADDRESS);
        console.log(`✅ ETH Balance: ${ethers.formatEther(ethBalance)} ETH`);

        // Test 3: USDC contract comparison
        console.log('\nTest 3: Checking which USDC address is correct...');
        const [oldCode, newCode] = await Promise.all([
            provider.getCode(BASE_USDC_OLD),
            provider.getCode(BASE_USDC_NEW)
        ]);
        
        const validAddress = oldCode !== '0x' ? BASE_USDC_OLD : (newCode !== '0x' ? BASE_USDC_NEW : null);
        if (!validAddress) {
            console.log('❌ Neither USDC address has a contract!');
            process.exit(1);
        }
        console.log(`✅ Correct USDC address found: ${validAddress}`);

        // Test 4: Verify USDC token info
        console.log('\nTest 4: Checking USDC token information...');
        const erc20Abi = [
            'function name() view returns (string)',
            'function symbol() view returns (string)',
        ];
        const usdcContract = new ethers.Contract(validAddress, erc20Abi, provider);
        const [name, symbol] = await Promise.all([
            usdcContract.name(),
            usdcContract.symbol(),
        ]);
        console.log(`✅ Token: ${name} (${symbol})`);

        console.log('\n-------------------------------------------');
        console.log('✅ ALL TESTS PASSED SUCCESSFULLY');
        console.log('-------------------------------------------\n');

    } catch (error: any) {
        console.error('\n❌ TEST FAILED');
        console.error('Error:', error.message);
        process.exit(1);
    }
}

main();
