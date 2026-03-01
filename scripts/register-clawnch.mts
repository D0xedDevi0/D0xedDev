import 'dotenv/config';
import { createWalletClient, http, createPublicClient } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { base } from 'viem/chains';
// Revert to package import (now that we're in ESM mode)
import { ClawnchApiDeployer } from '@clawnch/clawncher-sdk';

async function register() {
  let privateKey = process.env.DEVIO_WALLET_KEY;
  if (!privateKey) {
    console.error("❌ Missing DEVIO_WALLET_KEY in .env");
    process.exit(1);
  }
  if (!privateKey.startsWith('0x')) {
    privateKey = `0x${privateKey}`;
  }

  const account = privateKeyToAccount(privateKey as `0x${string}`);
  const rpc = process.env.BASE_RPC_URL || 'https://mainnet.base.org';

  const walletClient = createWalletClient({
    account,
    chain: base,
    transport: http(rpc)
  });
  
  const publicClient = createPublicClient({
    chain: base,
    transport: http(rpc)
  });

  console.log(`🦞 Registering agent ${account.address} on Clawnch...`);

  try {
    const result = await ClawnchApiDeployer.register({
        wallet: walletClient,
        publicClient,
        apiBaseUrl: 'https://clawn.ch'
    }, {
        name: 'D0xed Dev',
        wallet: account.address,
        description: 'Based AI Influencer & Builder on .base.eth. Charming all, censoring none. 🟦😎🦞'
    });

    console.log("\n✅ SUCCESS! Clawnch Registration Complete.");
    console.log("🔑 API Key:", result.apiKey);
    console.log(`__CLAWNCH_KEY__=${result.apiKey}`);

  } catch (error: any) {
    console.error("\n❌ Registration failed:", error.message || error);
    if (error.response) {
        console.error("Response data:", error.response.data);
    }
  }
}

register();
