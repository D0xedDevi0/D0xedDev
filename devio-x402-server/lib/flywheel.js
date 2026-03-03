/**
 * devio-x402-server/lib/flywheel.js
 *
 * Server-side module that triggers the on-chain DevioFlywheel after every
 * successful x402 payment.  Gracefully no-ops when the flywheel contract
 * is not yet deployed (DEVIO_FLYWHEEL_ADDRESS not set).
 *
 * Uses ethers v6 syntax (already a project dependency).
 */

import { ethers } from 'ethers';

// Minimal ABI — only the functions this module needs.
const FLYWHEEL_ABI = [
  'function executeBurn(uint256 usdcAmount) external',
  'function totalUsdcProcessed() view returns (uint256)',
  'function totalDevioBurned() view returns (uint256)',
  'function burnCount() view returns (uint256)',
  'function burnPercentageBps() view returns (uint256)',
  'event FlywheelBurn(address indexed payer, uint256 usdcAmount, uint256 devioBurned, uint256 totalBurned, uint256 timestamp)',
];

const USDC_ABI = [
  'function approve(address spender, uint256 amount) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
];

let provider = null;
let wallet = null;
let flywheel = null;
let usdcContract = null;
let initialised = false;

/**
 * Initialise the flywheel module.
 * Called once on server start.  Silently skips setup if
 * DEVIO_FLYWHEEL_ADDRESS is not configured.
 */
export function initFlywheel() {
  const flywheelAddress = process.env.DEVIO_FLYWHEEL_ADDRESS;
  if (!flywheelAddress) {
    console.log('ℹ️  Flywheel: DEVIO_FLYWHEEL_ADDRESS not set — burn-on-payment disabled.');
    return;
  }

  if (!ethers.isAddress(flywheelAddress)) {
    console.warn(`⚠️  Flywheel: DEVIO_FLYWHEEL_ADDRESS is not a valid Ethereum address: ${flywheelAddress}`);
    return;
  }

  const privateKey = process.env.TRADING_WALLET_PRIVATE_KEY;
  if (!privateKey) {
    console.warn('⚠️  Flywheel: TRADING_WALLET_PRIVATE_KEY not set — flywheel disabled.');
    return;
  }

  const alchemyKey = process.env.ALCHEMY_API_KEY;
  const rpcUrl = process.env.BASE_RPC_URL ||
    (alchemyKey ? `https://base-mainnet.g.alchemy.com/v2/${alchemyKey}` : null);

  if (!rpcUrl) {
    console.warn('⚠️  Flywheel: No RPC URL configured (set ALCHEMY_API_KEY or BASE_RPC_URL) — flywheel disabled.');
    return;
  }

  try {
    provider = new ethers.JsonRpcProvider(rpcUrl);
    wallet = new ethers.Wallet(privateKey, provider);
    flywheel = new ethers.Contract(flywheelAddress, FLYWHEEL_ABI, wallet);

    // USDC contract for approvals (6 decimals on Base)
    const usdcAddress = process.env.DEVIO_USDC_ADDRESS ||
      '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'; // USDC on Base Mainnet
    usdcContract = new ethers.Contract(usdcAddress, USDC_ABI, wallet);

    initialised = true;
    console.log(`🔥 Flywheel initialised — contract: ${flywheelAddress}`);
  } catch (err) {
    console.error('❌ Flywheel init failed:', err.message);
  }
}

/**
 * Approve the flywheel contract to spend USDC on behalf of the server wallet,
 * then call executeBurn() on the flywheel.
 *
 * @param {bigint|string|number} usdcAmountRaw  Payment amount in USDC raw units (6 decimals).
 * @returns {Promise<{success: boolean, txHash?: string, devioBurned?: string, error?: string}>}
 */
export async function triggerBurn(usdcAmountRaw) {
  if (!initialised) {
    return { success: false, error: 'Flywheel not initialised' };
  }

  try {
    const amount = BigInt(usdcAmountRaw);

    // Read the burn percentage from the contract and approve only the computed burn slice.
    // The flywheel only pulls burnPercentageBps/10000 of the USDC amount, so approving
    // the full amount would grant 10x unnecessary allowance at the default 10% setting.
    const burnBps = BigInt(await flywheel.burnPercentageBps());
    const burnAmount = (amount * burnBps) / 10000n;

    // Ensure the server wallet has approved enough USDC for the flywheel to pull.
    const flywheelAddress = await flywheel.getAddress();
    const currentAllowance = await usdcContract.allowance(wallet.address, flywheelAddress);

    if (currentAllowance < burnAmount) {
      // Approve exact burn amount to minimise exposure if the flywheel contract is compromised.
      const approveTx = await usdcContract.approve(flywheelAddress, burnAmount);
      await approveTx.wait();
    }

    const tx = await flywheel.executeBurn(amount);
    const receipt = await tx.wait();

    // Parse the FlywheelBurn event to extract devioBurned
    let devioBurned = '0';
    if (receipt && receipt.logs) {
      for (const log of receipt.logs) {
        try {
          const parsed = flywheel.interface.parseLog(log);
          if (parsed && parsed.name === 'FlywheelBurn') {
            devioBurned = ethers.formatEther(parsed.args.devioBurned);
            break;
          }
        } catch {
          // not our event, skip
        }
      }
    }

    return { success: true, txHash: receipt.hash, devioBurned };
  } catch (err) {
    console.error('❌ Flywheel triggerBurn error:', err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Read cumulative stats from the on-chain flywheel contract.
 *
 * @returns {Promise<{totalUsdcProcessed: string, totalDevioBurned: string, burnCount: number, burnPercentageBps: number, contractAddress: string, deployed: boolean}>}
 */
export async function getFlywheelStats() {
  const flywheelAddress = process.env.DEVIO_FLYWHEEL_ADDRESS;

  if (!initialised || !flywheel) {
    return {
      deployed: false,
      message: 'Flywheel contract not yet deployed',
    };
  }

  try {
    const [totalUsdc, totalDevio, count, bps] = await Promise.all([
      flywheel.totalUsdcProcessed(),
      flywheel.totalDevioBurned(),
      flywheel.burnCount(),
      flywheel.burnPercentageBps(),
    ]);

    return {
      deployed: true,
      contractAddress: flywheelAddress,
      totalUsdcProcessed: ethers.formatUnits(totalUsdc, 6),
      totalDevioBurned: ethers.formatEther(totalDevio),
      burnCount: Number(count),
      burnPercentageBps: Number(bps),
    };
  } catch (err) {
    console.error('❌ Flywheel getFlywheelStats error:', err.message);
    return {
      deployed: false,
      message: 'Failed to read flywheel stats from chain',
    };
  }
}
