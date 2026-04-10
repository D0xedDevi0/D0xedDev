import 'dotenv/config';
import { createPublicClient, http, formatEther } from 'viem';
import { base } from 'viem/chains';
import { ClawnchClient } from '@clawnch/clawncher-sdk';

async function checkFees() {
  const apiKey = process.env.CLAWNCH_API_KEY;
  const tokenAddress = process.env.DEVIO_TOKEN_ADDRESS;
  const walletAddress = "0x23129c0472172D75bEd1e6dd061301796760Ecd9"; // D0xed Dev

  if (!apiKey || !tokenAddress) {
    console.error("Missing config.");
    process.exit(1);
  }

  const client = new ClawnchClient(); // Public read client
  const publicClient = createPublicClient({ chain: base, transport: http() });

  console.log(`💰 Checking fees for $DEVIO (${tokenAddress})...`);

  try {
    // 1. Check Unclaimed Fees (via Clawnch API/Reader)
    // Note: The SDK's 'getAvailableFees' might need the specific fee contract logic
    // For now, let's query the token balance on the fee distributor if known, 
    // or just check the wallet's current holdings to see if we auto-claimed anything.
    
    const ethBalance = await publicClient.getBalance({ address: walletAddress as `0x${string}` });
    console.log(`Wallet ETH: ${formatEther(ethBalance)}`);

    // TODO: Use SDK claimer to check pending fees
    // const claimer = new ClawncherClaimer(...) 
    // For this script, we'll just report the wallet status as a proxy for "did we get rich yet"
    
    console.log("To fully check pending unclaimed fees, we need to interact with the Clawnch FeeDistributor contract.");
    console.log("For now, monitor the Clawnch dashboard: https://clawn.ch/dashboard");

  } catch (error) {
    console.error("Check failed:", error);
  }
}

checkFees();
