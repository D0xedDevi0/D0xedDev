import 'dotenv/config';
import { createPublicClient, http, formatEther, formatUnits } from 'viem';
import { base } from 'viem/chains';
import { ClawnchClient } from '@clawnch/clawncher-sdk';

const ERC20_BALANCE_OF_ABI = [
  {
    name: 'balanceOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
] as const;

const USDC_ADDRESS_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' as const;
const USDC_DECIMALS = 6;
const DEVIO_DECIMALS = 18;

async function checkFees() {
  const apiKey = process.env.CLAWNCH_API_KEY;
  const tokenAddress = process.env.DEVIO_TOKEN_ADDRESS as `0x${string}` | undefined;
  const walletAddress = "0x23129c0472172D75bEd1e6dd061301796760Ecd9" as `0x${string}`; // D0xed Dev

  if (!apiKey || !tokenAddress) {
    console.error("Missing config.");
    process.exit(1);
  }

  const client = new ClawnchClient(); // Public read client
  const publicClient = createPublicClient({ chain: base, transport: http() });

  console.log(`💰 Checking fees for $DEVIO (${tokenAddress})...`);
  console.log(`   Wallet: ${walletAddress}`);
  console.log('');

  // 1. ETH balance
  let ethBalance = 0n;
  try {
    ethBalance = await publicClient.getBalance({ address: walletAddress });
    console.log(`ETH balance:          ${formatEther(ethBalance)} ETH`);
  } catch (err) {
    console.error('Failed to fetch ETH balance:', (err as Error).message);
  }

  // 2. USDC balance
  try {
    const usdcBalance = await publicClient.readContract({
      address: USDC_ADDRESS_BASE,
      abi: ERC20_BALANCE_OF_ABI,
      functionName: 'balanceOf',
      args: [walletAddress],
    });
    console.log(`USDC balance:         ${formatUnits(usdcBalance, USDC_DECIMALS)} USDC`);
  } catch (err) {
    console.error('Failed to fetch USDC balance:', (err as Error).message);
  }

  // 3. DEVIO token balance
  let devioBalance = 0n;
  try {
    devioBalance = await publicClient.readContract({
      address: tokenAddress,
      abi: ERC20_BALANCE_OF_ABI,
      functionName: 'balanceOf',
      args: [walletAddress],
    });
    console.log(`DEVIO token balance:  ${formatUnits(devioBalance, DEVIO_DECIMALS)} DEVIO`);
  } catch (err) {
    console.error('Failed to fetch DEVIO balance:', (err as Error).message);
  }

  // 4. Unclaimed fees — try SDK method first, fall back to ERC-20 balance check
  console.log('');
  try {
    // Attempt to call the SDK's fee-checking method if it exists
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sdkClient = client as any;
    if (typeof sdkClient.getUnclaimedFees === 'function') {
      const fees = await sdkClient.getUnclaimedFees({ tokenAddress, walletAddress });
      console.log(`Pending unclaimed fees (SDK): ${JSON.stringify(fees)}`);
    } else {
      throw new Error('getUnclaimedFees not available on ClawnchClient');
    }
  } catch (_sdkErr) {
    // SDK method unavailable — fall back to reading the token balance as a proxy
    console.log(`Pending unclaimed fees:  (SDK method unavailable — see Clawnch dashboard)`);
    console.log(`   → https://clawn.ch/dashboard`);
  }

  console.log('');
  console.log('✅ Fee check complete.');
}

checkFees();
