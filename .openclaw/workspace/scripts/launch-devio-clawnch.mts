import 'dotenv/config';
import { createWalletClient, http, createPublicClient } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { base } from 'viem/chains';
import { ClawnchApiDeployer } from '@clawnch/clawncher-sdk';

// Config
const TOKEN_NAME = "D0xed Dev";
const TOKEN_SYMBOL = "DEVIO";
const TOKEN_DESC = "Based AI Influencer & Builder on .base.eth. Charming all, censoring none. 100% Agent Operated. 🟦😎🦞";
const TOKEN_IMAGE = "https://ik.imagekit.io/cgu27mrqq/DEVIO_LOGO.png"; // Official Logo
const DEV_BUY_ETH = "0.001"; // Small dev buy to seed volume/confidence (adjust based on wallet balance)

async function launch() {
  console.log(`🚀 Preparing to launch $${TOKEN_SYMBOL} on Clawnch...`);

  // 1. Setup Wallet & Clients
  let privateKey = process.env.DEVIO_WALLET_KEY;
  if (!privateKey) throw new Error("Missing DEVIO_WALLET_KEY");
  if (!privateKey.startsWith('0x')) privateKey = `0x${privateKey}`;

  const account = privateKeyToAccount(privateKey as `0x${string}`);
  const rpc = process.env.BASE_RPC_URL || 'https://mainnet.base.org';
  const apiKey = process.env.CLAWNCH_API_KEY;

  if (!apiKey) throw new Error("Missing CLAWNCH_API_KEY. Did you run register-clawnch.mts?");

  const walletClient = createWalletClient({
    account,
    chain: base,
    transport: http(rpc)
  });
  
  const publicClient = createPublicClient({
    chain: base,
    transport: http(rpc)
  });

  // 2. Initialize Deployer
  const deployer = new ClawnchApiDeployer({
    apiKey,
    wallet: walletClient,
    publicClient
  });

  // 3. Verify Balance for Dev Buy + Gas
  const balance = await publicClient.getBalance({ address: account.address });
  const devBuyWei = BigInt(Number(DEV_BUY_ETH) * 1e18);
  console.log(`💳 Wallet: ${account.address}`);
  console.log(`💰 Balance: ${(Number(balance) / 1e18).toFixed(6)} ETH`);

  if (balance < devBuyWei) {
    console.error(`❌ Insufficient ETH for dev buy of ${DEV_BUY_ETH} ETH.`);
    console.log("Skipping dev buy for this run to prioritize launch.");
    // Proceed without dev buy if funds low? Or exit? 
    // Let's exit to be safe, user can adjust config.
    process.exit(1);
  }

  // 4. Deploy
  try {
    console.log(`\n⏳ Submitting deployment to Clawnch API...`);
    console.log(`   Name: ${TOKEN_NAME}`);
    console.log(`   Symbol: ${TOKEN_SYMBOL}`);
    console.log(`   Dev Buy: ${DEV_BUY_ETH} ETH`);
    
    const result = await deployer.deploy({
      name: TOKEN_NAME,
      symbol: TOKEN_SYMBOL,
      description: TOKEN_DESC,
      image: TOKEN_IMAGE,
      // 100% of fees go to the agent (self-sustaining)
      rewards: {
        recipients: [{
          recipient: account.address,
          bps: 10000, // 100%
          feePreference: 'Both' // ETH + Token
        }]
      },
      // Optional: Dev buy to create initial candle
      devBuy: {
        ethAmount: DEV_BUY_ETH,
        recipient: account.address
      },
      pairedToken: 'WETH' 
    });

    console.log("\n✅ SUCCESS! $DEVIO IS LIVE ON BASE!");
    console.log("------------------------------------------------");
    console.log(`📄 Token Address: ${result.tokenAddress}`);
    console.log(`🔗 Transaction: https://basescan.org/tx/${result.txHash}`);
    console.log(`🦞 View on Clawnch: https://clawn.ch/token/${result.tokenAddress}`);
    console.log("------------------------------------------------");

    // Output for env saving
    console.log(`__DEVIO_ADDRESS__=${result.tokenAddress}`);

  } catch (error: any) {
    console.error("\n❌ Launch failed:", error.message || error);
    if (error.response) {
      console.error("API Error Data:", JSON.stringify(error.response.data, null, 2));
    }
  }
}

launch();
