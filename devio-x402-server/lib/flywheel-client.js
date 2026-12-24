/**
 * DevioFlywheel Client
 * Server-side client for triggering $DEVIO burn via the DevioFlywheel contract.
 *
 * Set FLYWHEEL_DRY_RUN=false in .env to execute real on-chain transactions.
 * Default is DRY_RUN mode — logs but never touches the chain.
 */

import { JsonRpcProvider, Wallet, Contract, parseUnits } from 'ethers';

// ── Minimal ABI for the DevioFlywheel contract ────────────────────────────
const FLYWHEEL_ABI = [
  'function processBurn(address payer, uint256 usdcAmount) external',
  'function getStats() external view returns (uint256 totalUsdcProcessed, uint256 totalDevioBurned, uint256 burnCount, uint256 burnPercentageBps, uint256 lastBurnTimestamp)',
  'function burnPercentageBps() external view returns (uint256)',
  'function totalUsdcProcessed() external view returns (uint256)',
  'function totalDevioBurned() external view returns (uint256)',
  'function burnCount() external view returns (uint256)',
  'function lastBurnTimestamp() external view returns (uint256)',
  'event FlywheelBurn(address indexed payer, uint256 usdcAmount, uint256 devioBurned, uint256 totalBurned)',
];

// ── Config from environment ────────────────────────────────────────────────
const DRY_RUN = process.env.FLYWHEEL_DRY_RUN !== 'false'; // default: true
const FLYWHEEL_ADDRESS = process.env.DEVIO_FLYWHEEL_ADDRESS || null;
const PRIVATE_KEY = process.env.FLYWHEEL_WALLET_PRIVATE_KEY || null;
const RPC_URL = process.env.BASE_RPC_URL || null;
const USDC_ADDRESS = process.env.DEVIO_USDC_ADDRESS ||
  '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'; // USDC on Base Mainnet

// USDC ERC-20 surface needed for flywheel pull-approvals: processBurn pulls its
// slice via safeTransferFrom(msg.sender), so the wallet must have allowance.
const USDC_ABI = [
  'function approve(address spender, uint256 amount) external returns (bool)',
  'function allowance(address owner, address spender) external view returns (uint256)',
];

let _signer = null;
let _contract = null;
let _usdc = null;

/**
 * Lazily initialises and returns the flywheel contract instance.
 * Returns null if any required env var is missing.
 */
function getSigner() {
  if (_signer) return _signer;
  if (!PRIVATE_KEY || !RPC_URL) return null;

  try {
    const provider = new JsonRpcProvider(RPC_URL);
    _signer = new Wallet(PRIVATE_KEY, provider);
    return _signer;
  } catch (err) {
    console.error('[flywheel-client] Failed to initialise signer:', err.message);
    return null;
  }
}

function getContract() {
  if (_contract) return _contract;
  if (!FLYWHEEL_ADDRESS) return null;

  const signer = getSigner();
  if (!signer) return null;

  try {
    _contract = new Contract(FLYWHEEL_ADDRESS, FLYWHEEL_ABI, signer);
    return _contract;
  } catch (err) {
    console.error('[flywheel-client] Failed to initialise contract:', err.message);
    return null;
  }
}

function getUsdc() {
  if (_usdc) return _usdc;

  const signer = getSigner();
  if (!signer) return null;

  try {
    _usdc = new Contract(USDC_ADDRESS, USDC_ABI, signer);
    return _usdc;
  } catch (err) {
    console.error('[flywheel-client] Failed to initialise USDC contract:', err.message);
    return null;
  }
}

/**
 * Trigger a $DEVIO burn for a completed x402 payment.
 *
 * This function is designed to be fire-and-forget — it never throws so the
 * caller's response pipeline is never blocked or crashed.
 *
 * @param {string} payerAddress  Wallet address of the API payer.
 * @param {number} usdcAmount    USDC amount paid (human-readable, e.g. 0.01).
 * @returns {Promise<{success: boolean, txHash?: string, dryRun: boolean, error?: string}>}
 */
export async function triggerBurn(payerAddress, usdcAmount) {
  const context = { payerAddress, usdcAmount, dryRun: DRY_RUN };

  if (DRY_RUN) {
    console.log('[flywheel-client] DRY RUN — burn skipped:', context);
    return { success: true, dryRun: true };
  }

  if (!FLYWHEEL_ADDRESS) {
    console.warn('[flywheel-client] DEVIO_FLYWHEEL_ADDRESS not set — burn skipped');
    return { success: false, dryRun: false, error: 'DEVIO_FLYWHEEL_ADDRESS not configured' };
  }

  if (!PRIVATE_KEY) {
    console.warn('[flywheel-client] FLYWHEEL_WALLET_PRIVATE_KEY not set — burn skipped');
    return { success: false, dryRun: false, error: 'FLYWHEEL_WALLET_PRIVATE_KEY not configured' };
  }

  if (!RPC_URL) {
    console.warn('[flywheel-client] BASE_RPC_URL not set — burn skipped');
    return { success: false, dryRun: false, error: 'BASE_RPC_URL not configured' };
  }

  try {
    const contract = getContract();
    if (!contract) {
      return { success: false, dryRun: false, error: 'Contract initialisation failed' };
    }

    // Convert human-readable USDC amount to 6-decimal units
    const usdcUnits = parseUnits(usdcAmount.toFixed(6), 6);

    // processBurn pulls its slice via safeTransferFrom(msg.sender). Approve the
    // exact burn slice on demand (no standing allowance) — same minimal-exposure
    // pattern the legacy lib/flywheel.js documented.
    const usdc = getUsdc();
    if (!usdc) {
      return { success: false, dryRun: false, error: 'USDC contract initialisation failed' };
    }
    const signer = getSigner();
    const burnBps = BigInt(await contract.burnPercentageBps());
    const burnSlice = (usdcUnits * burnBps) / 10000n;
    const allowance = await usdc.allowance(signer.address, FLYWHEEL_ADDRESS);
    if (allowance < burnSlice) {
      const approveTx = await usdc.approve(FLYWHEEL_ADDRESS, burnSlice);
      await approveTx.wait();
      console.log(`[flywheel-client] USDC approve tx: ${approveTx.hash} (slice ${burnSlice})`);
    }

    console.log(`[flywheel-client] Triggering burn: payer=${payerAddress} usdc=${usdcAmount}`);
    const tx = await contract.processBurn(payerAddress, usdcUnits);
    const receipt = await tx.wait();

    console.log(`[flywheel-client] ✅ Burn confirmed: txHash=${receipt.hash}`);
    return { success: true, dryRun: false, txHash: receipt.hash };
  } catch (err) {
    // Never re-throw — always fail gracefully so API responses are unaffected
    console.error('[flywheel-client] ❌ Burn failed (non-fatal):', err.message);
    return { success: false, dryRun: false, error: err.message };
  }
}

/**
 * Fetch on-chain flywheel stats (read-only, uses provider — no private key required).
 * Returns null on any error.
 *
 * @returns {Promise<{totalUsdcProcessed: bigint, totalDevioBurned: bigint, burnCount: bigint, burnPercentageBps: bigint, lastBurnTimestamp: bigint} | null>}
 */
export async function getFlywheelStats() {
  if (!FLYWHEEL_ADDRESS || !RPC_URL) return null;

  try {
    const provider = new JsonRpcProvider(RPC_URL);
    const contract = new Contract(FLYWHEEL_ADDRESS, FLYWHEEL_ABI, provider);
    const [totalUsdcProcessed, totalDevioBurned, burnCount, burnPercentageBps, lastBurnTimestamp] =
      await contract.getStats();

    return { totalUsdcProcessed, totalDevioBurned, burnCount, burnPercentageBps, lastBurnTimestamp };
  } catch (err) {
    console.error('[flywheel-client] Failed to fetch stats:', err.message);
    return null;
  }
}
