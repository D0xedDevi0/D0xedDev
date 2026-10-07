/**
 * Trading Engine — Risk Guard
 * Portfolio-level safety checks run BEFORE any trade is executed.
 * This is separate from the scam detector (token-level risk).
 */

import { ethers } from 'ethers';
import { readFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { TradeSignal } from './token-scanner.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const POSITIONS_PATH = resolve(__dirname, '../data/positions.json');

/**
 * Flag ids that block entry outright, regardless of the aggregate safety score.
 * `honeypot` (ERC-20 sell-simulation failure) and the B20/Cobalt issuer powers:
 * seizure, frozen transfers, and allowlist-gated transfers. See
 * `skills/scam-detector/scripts/b20-cobalt.ts`.
 */
const HARD_VETO_FLAG_IDS = new Set([
  'honeypot',
  'b20_issuer_seize',
  'b20_transfer_paused',
  'b20_transfer_gated',
]);

// ─── Types ────────────────────────────────────────────────────────────────────

export interface RiskValidation {
  approved: boolean;
  reason?: string;
  walletBalanceEth: number;
  openPositionCount: number;
  dailyLossEth: number;
}

interface PositionsStore {
  openPositions: { tokenAddress: string }[];
  closedPositions: {
    sellTimestamp: string;
    pnlEth: number;
  }[];
  stats: { totalTrades: number; winRate: number; totalPnlEth: number };
}

// ─── Main export ──────────────────────────────────────────────────────────────

/**
 * Validate portfolio-level risk before executing a trade.
 * Returns a RiskValidation object indicating whether the trade is approved.
 */
export async function validateTradeRisk(
  signal: TradeSignal,
  wallet: ethers.Wallet | ethers.VoidSigner,
  provider: ethers.Provider,
): Promise<RiskValidation> {
  const ethPerTrade = parseFloat(process.env.ETH_PER_TRADE ?? '0.01');
  const maxOpenPositions = parseInt(process.env.MAX_OPEN_POSITIONS ?? '3', 10);
  const dailyLossLimitEth = parseFloat(process.env.DAILY_LOSS_LIMIT_ETH ?? '0.05');
  const minSafetyScore = parseInt(process.env.MIN_TRADE_SAFETY_SCORE ?? '65', 10);
  const gasBufferEth = 0.005;

  let walletBalanceEth = 0;
  let openPositionCount = 0;
  let dailyLossEth = 0;

  try {
    const balanceWei = await provider.getBalance(wallet.address);
    walletBalanceEth = parseFloat(ethers.formatEther(balanceWei));
  } catch (err) {
    console.warn('[risk-guard] Failed to fetch wallet balance, defaulting to 0:', (err as Error).message);
  }

  let store: PositionsStore | null = null;
  try {
    const raw = await readFile(POSITIONS_PATH, 'utf-8');
    store = JSON.parse(raw) as PositionsStore;
    openPositionCount = store.openPositions.length;
  } catch (err) {
    console.warn('[risk-guard] Failed to read positions store, defaulting to empty state:', (err as Error).message);
  }

  // Calculate today's realized losses
  if (store) {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayLosses = store.closedPositions
      .filter(
        (p) => new Date(p.sellTimestamp) >= todayStart && p.pnlEth < 0,
      )
      .reduce((sum, p) => sum + Math.abs(p.pnlEth), 0);
    dailyLossEth = todayLosses;
  }

  // ── Checks ────────────────────────────────────────────────────────────────

  // 1. Wallet balance
  if (walletBalanceEth < ethPerTrade + gasBufferEth) {
    return {
      approved: false,
      reason: 'Insufficient ETH balance',
      walletBalanceEth,
      openPositionCount,
      dailyLossEth,
    };
  }

  // 2. Max open positions
  if (openPositionCount >= maxOpenPositions) {
    return {
      approved: false,
      reason: 'Max open positions reached',
      walletBalanceEth,
      openPositionCount,
      dailyLossEth,
    };
  }

  // 3. Duplicate position
  const alreadyHolding = store?.openPositions.some(
    (p) => p.tokenAddress.toLowerCase() === signal.tokenAddress.toLowerCase(),
  ) ?? false;
  if (alreadyHolding) {
    return {
      approved: false,
      reason: 'Already holding this token',
      walletBalanceEth,
      openPositionCount,
      dailyLossEth,
    };
  }

  // 4. Daily loss limit
  if (dailyLossEth >= dailyLossLimitEth) {
    return {
      approved: false,
      reason: 'Daily loss limit reached',
      walletBalanceEth,
      openPositionCount,
      dailyLossEth,
    };
  }

  // 5. Minimum safety score
  if (signal.safetyScore < minSafetyScore) {
    return {
      approved: false,
      reason: `Safety score too low: ${signal.safetyScore}/100`,
      walletBalanceEth,
      openPositionCount,
      dailyLossEth,
    };
  }

  // 6. Hard veto — issuer-controlled exit traps.
  //
  // A score threshold alone is the wrong gate for Base B20 native tokens (Cobalt,
  // 2026-09-30): a token can score 75/100 on the aggregate and still let the issuer
  // freeze transfers or reassign a holder's balance via seizeWithMemo. Those powers are
  // readable on-chain before entry, so they veto outright rather than merely shaving
  // points. Set ALLOW_ISSUER_CONTROLLED_TOKENS=true to opt out (explicit, non-default).
  if (process.env.ALLOW_ISSUER_CONTROLLED_TOKENS !== 'true') {
    const veto = signal.riskProfile?.flags?.find(
      (f) => f.detected && HARD_VETO_FLAG_IDS.has(f.id),
    );
    if (veto) {
      return {
        approved: false,
        reason: `Hard veto — ${veto.label}: ${veto.description}`,
        walletBalanceEth,
        openPositionCount,
        dailyLossEth,
      };
    }
  }

  return {
    approved: true,
    walletBalanceEth,
    openPositionCount,
    dailyLossEth,
  };
}
