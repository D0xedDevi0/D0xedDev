/**
 * Trading Engine — Trade Executor
 * Executes buy and sell swaps via Aerodrome Router on Base Mainnet.
 * Uses ethers v6.
 */

import { ethers } from 'ethers';
import { TradeSignal } from './token-scanner.js';

// ─── Addresses ────────────────────────────────────────────────────────────────

const AERODROME_ROUTER = '0xcF77a3Ba9A5CA399B7c97c74d54e5b1Beb874E43';
const AERODROME_FACTORY = '0x420DD381b31aEf6683db6B902084cB0FFECe40Da';
const WETH = '0x4200000000000000000000000000000000000006';

// ─── ABIs ─────────────────────────────────────────────────────────────────────

const ROUTER_ABI = [
  'function swapExactETHForTokens(uint256 amountOutMin, tuple(address from, address to, bool stable, address factory)[] routes, address to, uint256 deadline) payable returns (uint256[] amounts)',
  'function swapExactTokensForETH(uint256 amountIn, uint256 amountOutMin, tuple(address from, address to, bool stable, address factory)[] routes, address to, uint256 deadline) returns (uint256[] amounts)',
  'function getAmountsOut(uint256 amountIn, tuple(address from, address to, bool stable, address factory)[] routes) view returns (uint256[] amounts)',
];

const ERC20_ABI = [
  'function approve(address spender, uint256 amount) returns (bool)',
  'function balanceOf(address account) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
];

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TradeResult {
  success: boolean;
  txHash?: string;
  tokenAddress: string;
  tokenSymbol: string;
  type: 'BUY' | 'SELL';
  ethAmount: number;
  tokenAmount: number;
  timestamp: string;
  error?: string;
}

export interface OpenPosition {
  tokenAddress: string;
  tokenSymbol: string;
  poolAddress: string;
  buyTxHash: string;
  buyPrice: number;
  buyEthAmount: number;
  buyTokenAmount: number;
  buyTimestamp: string;
  safetyScore: number;
  riskFlags?: string[];
  currentPrice?: number;
  pnlPercent?: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildRoute(from: string, to: string): { from: string; to: string; stable: boolean; factory: string }[] {
  return [{ from, to, stable: false, factory: AERODROME_FACTORY }];
}

// ─── Exported functions ───────────────────────────────────────────────────────

/**
 * Buy a token using ETH via Aerodrome Router.
 */
export async function buyToken(signal: TradeSignal, wallet: ethers.Wallet | ethers.VoidSigner): Promise<TradeResult> {
  const isDryRun = process.env.TRADING_DRY_RUN !== 'false';
  const ethPerTrade = process.env.ETH_PER_TRADE ?? '0.01';
  const slippageBps = parseInt(process.env.MAX_SLIPPAGE_BPS ?? '500', 10);

  const router = new ethers.Contract(AERODROME_ROUTER, ROUTER_ABI, wallet);
  const token = new ethers.Contract(signal.tokenAddress, ERC20_ABI, wallet.provider!);

  let tokenSymbol = 'UNKNOWN';
  try {
    tokenSymbol = await token.symbol();
  } catch {
    // symbol() may not exist
  }

  const ethAmountWei = ethers.parseEther(ethPerTrade);
  const route = buildRoute(WETH, signal.tokenAddress);

  try {
    // Get expected output
    const amounts: bigint[] = await router.getAmountsOut(ethAmountWei, route);
    const expectedOut = amounts[amounts.length - 1];
    const minOut = (expectedOut * BigInt(10000 - slippageBps)) / 10000n;
    const deadline = Math.floor(Date.now() / 1000) + 300; // 5 minutes

    if (isDryRun) {
      const tokenDecimals: number = await token.decimals().catch(() => 18);
      const tokenAmt = parseFloat(ethers.formatUnits(expectedOut, tokenDecimals));
      console.log(
        `📋 DRY RUN BUY: ${ethPerTrade} ETH → ~${tokenAmt.toFixed(4)} ${tokenSymbol} (simulated)`,
      );
      return {
        success: true,
        txHash: 'DRY_RUN_SIMULATED',
        tokenAddress: signal.tokenAddress,
        tokenSymbol,
        type: 'BUY',
        ethAmount: parseFloat(ethPerTrade),
        tokenAmount: tokenAmt,
        timestamp: new Date().toISOString(),
      };
    }

    const tx = await router.swapExactETHForTokens(minOut, route, wallet.address, deadline, {
      value: ethAmountWei,
    });
    const receipt = await tx.wait();

    const tokenDecimals: number = await token.decimals().catch(() => 18);
    const tokenAmt = parseFloat(ethers.formatUnits(expectedOut, tokenDecimals));

    console.log(
      `🟢 BUY executed: ${ethPerTrade} ETH → ${tokenAmt.toFixed(4)} ${tokenSymbol} | tx: ${receipt.hash}`,
    );

    return {
      success: true,
      txHash: receipt.hash,
      tokenAddress: signal.tokenAddress,
      tokenSymbol,
      type: 'BUY',
      ethAmount: parseFloat(ethPerTrade),
      tokenAmount: tokenAmt,
      timestamp: new Date().toISOString(),
    };
  } catch (err) {
    const error = (err as Error).message;
    console.error(`❌ BUY failed for ${signal.tokenAddress}: ${error}`);
    return {
      success: false,
      tokenAddress: signal.tokenAddress,
      tokenSymbol,
      type: 'BUY',
      ethAmount: parseFloat(ethPerTrade),
      tokenAmount: 0,
      timestamp: new Date().toISOString(),
      error,
    };
  }
}

/**
 * Sell an open position back to ETH via Aerodrome Router.
 */
export async function sellToken(position: OpenPosition, wallet: ethers.Wallet | ethers.VoidSigner): Promise<TradeResult> {
  const isDryRun = process.env.TRADING_DRY_RUN !== 'false';
  const slippageBps = parseInt(process.env.MAX_SLIPPAGE_BPS ?? '500', 10);

  const router = new ethers.Contract(AERODROME_ROUTER, ROUTER_ABI, wallet);
  const token = new ethers.Contract(position.tokenAddress, ERC20_ABI, wallet);

  try {
    const balance: bigint = await token.balanceOf(wallet.address);
    const tokenDecimals: number = await token.decimals().catch(() => 18);
    const tokenAmt = parseFloat(ethers.formatUnits(balance, tokenDecimals));

    const route = buildRoute(position.tokenAddress, WETH);
    const amounts: bigint[] = await router.getAmountsOut(balance, route);
    const expectedEth = amounts[amounts.length - 1];
    const minOut = (expectedEth * BigInt(10000 - slippageBps)) / 10000n;
    const deadline = Math.floor(Date.now() / 1000) + 300;
    const ethAmt = parseFloat(ethers.formatEther(expectedEth));

    if (isDryRun) {
      console.log(
        `📋 DRY RUN SELL: ${tokenAmt.toFixed(4)} ${position.tokenSymbol} → ~${ethAmt.toFixed(6)} ETH (simulated)`,
      );
      return {
        success: true,
        txHash: 'DRY_RUN_SIMULATED',
        tokenAddress: position.tokenAddress,
        tokenSymbol: position.tokenSymbol,
        type: 'SELL',
        ethAmount: ethAmt,
        tokenAmount: tokenAmt,
        timestamp: new Date().toISOString(),
      };
    }

    // Approve router
    const approveTx = await token.approve(AERODROME_ROUTER, balance);
    await approveTx.wait();

    const tx = await router.swapExactTokensForETH(balance, minOut, route, wallet.address, deadline);
    const receipt = await tx.wait();

    console.log(
      `🔴 SELL executed: ${tokenAmt.toFixed(4)} ${position.tokenSymbol} → ${ethAmt.toFixed(6)} ETH | tx: ${receipt.hash}`,
    );

    return {
      success: true,
      txHash: receipt.hash,
      tokenAddress: position.tokenAddress,
      tokenSymbol: position.tokenSymbol,
      type: 'SELL',
      ethAmount: ethAmt,
      tokenAmount: tokenAmt,
      timestamp: new Date().toISOString(),
    };
  } catch (err) {
    const error = (err as Error).message;
    console.error(`❌ SELL failed for ${position.tokenAddress}: ${error}`);
    return {
      success: false,
      tokenAddress: position.tokenAddress,
      tokenSymbol: position.tokenSymbol,
      type: 'SELL',
      ethAmount: 0,
      tokenAmount: 0,
      timestamp: new Date().toISOString(),
      error,
    };
  }
}

/**
 * Get the current price of a token in ETH using getAmountsOut.
 * Returns price as a number (ETH per 1 token).
 */
export async function getTokenPrice(tokenAddress: string, provider: ethers.Provider): Promise<number> {
  try {
    const router = new ethers.Contract(AERODROME_ROUTER, ROUTER_ABI, provider);
    const token = new ethers.Contract(tokenAddress, ERC20_ABI, provider);
    const decimals: number = await token.decimals().catch(() => 18);
    const oneToken = ethers.parseUnits('1', decimals);
    const route = buildRoute(tokenAddress, WETH);
    const amounts: bigint[] = await router.getAmountsOut(oneToken, route);
    return parseFloat(ethers.formatEther(amounts[amounts.length - 1]));
  } catch {
    return 0;
  }
}
