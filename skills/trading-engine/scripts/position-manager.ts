/**
 * Trading Engine — Position Manager
 * Tracks open and closed positions, calculates P&L, and triggers exits.
 */

import { readFile, writeFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ethers } from 'ethers';
import { TradeSignal } from './token-scanner.js';
import { TradeResult, OpenPosition, getTokenPrice } from './trade-executor.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const POSITIONS_PATH = resolve(__dirname, '../data/positions.json');
const SCAM_PATTERNS_PATH = resolve(__dirname, '../../scam-detector/data/known-scam-patterns.json');

// ─── Types ────────────────────────────────────────────────────────────────────

export interface PositionStats {
  totalTrades: number;
  winRate: number;
  totalPnlEth: number;
}

interface PositionsStore {
  openPositions: OpenPosition[];
  closedPositions: ClosedPosition[];
  stats: PositionStats;
}

interface ClosedPosition extends OpenPosition {
  sellTxHash: string;
  sellTimestamp: string;
  sellEthAmount: number;
  pnlEth: number;
  exitReason: 'TAKE_PROFIT' | 'STOP_LOSS' | 'MAX_HOLD' | 'MANUAL';
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function loadStore(): Promise<PositionsStore> {
  const raw = await readFile(POSITIONS_PATH, 'utf-8');
  return JSON.parse(raw) as PositionsStore;
}

async function saveStore(store: PositionsStore): Promise<void> {
  await writeFile(POSITIONS_PATH, JSON.stringify(store, null, 2), 'utf-8');
}

function calcPnlPercent(buyPrice: number, currentPrice: number): number {
  if (buyPrice === 0) return 0;
  return ((currentPrice - buyPrice) / buyPrice) * 100;
}

// ─── Exported functions ───────────────────────────────────────────────────────

/** Save a new open position after a successful buy. */
export function openPosition(signal: TradeSignal, result: TradeResult): void {
  if (!result.success) return;

  const buyPrice = result.tokenAmount > 0 ? result.ethAmount / result.tokenAmount : 0;

  const position: OpenPosition = {
    tokenAddress: signal.tokenAddress,
    tokenSymbol: result.tokenSymbol,
    poolAddress: signal.poolAddress,
    buyTxHash: result.txHash ?? '',
    buyPrice,
    buyEthAmount: result.ethAmount,
    buyTokenAmount: result.tokenAmount,
    buyTimestamp: result.timestamp,
    safetyScore: signal.safetyScore,
    riskFlags: signal.riskProfile.flags.filter((f) => f.detected).map((f) => f.id),
  };

  // Fire and forget — we don't want to block the caller
  loadStore()
    .then((store) => {
      store.openPositions.push(position);
      return saveStore(store);
    })
    .catch((err) => console.error('❌ Failed to save open position:', (err as Error).message));
}

/** Close a position, calculate final P&L, update stats, and log to trade history. */
export function closePosition(
  tokenAddress: string,
  result: TradeResult,
  exitReason: ClosedPosition['exitReason'] = 'MANUAL',
): void {
  loadStore()
    .then(async (store) => {
      const idx = store.openPositions.findIndex((p) => p.tokenAddress === tokenAddress);
      if (idx === -1) return;

      const position = store.openPositions[idx];
      store.openPositions.splice(idx, 1);

      const pnlEth = result.ethAmount - position.buyEthAmount;
      const sellPrice = result.tokenAmount > 0 ? result.ethAmount / result.tokenAmount : 0;
      const pnlPercent = calcPnlPercent(position.buyPrice, sellPrice);

      const closed: ClosedPosition = {
        ...position,
        sellTxHash: result.txHash ?? '',
        sellTimestamp: result.timestamp,
        sellEthAmount: result.ethAmount,
        pnlEth,
        pnlPercent,
        exitReason,
      };
      store.closedPositions.push(closed);

      // Update stats
      store.stats.totalTrades += 1;
      store.stats.totalPnlEth += pnlEth;
      const wins = store.closedPositions.filter((p) => (p.pnlPercent ?? 0) > 0).length;
      store.stats.winRate =
        store.closedPositions.length > 0
          ? (wins / store.closedPositions.length) * 100
          : 0;

      await saveStore(store);

      // Append to scam-detector trade history for Phase 3 training data
      await appendTradeHistory({
        tokenAddress,
        safetyScore: position.safetyScore,
        riskFlags: position.riskFlags ?? [],
        buyTimestamp: position.buyTimestamp,
        sellTimestamp: result.timestamp,
        holdMinutes: Math.round(
          (new Date(result.timestamp).getTime() - new Date(position.buyTimestamp).getTime()) / 60000,
        ),
        pnlPercent,
        profitable: pnlPercent > 0,
        exitReason,
      });
    })
    .catch((err) => console.error('❌ Failed to close position:', (err as Error).message));
}

async function appendTradeHistory(entry: {
  tokenAddress: string;
  safetyScore: number;
  riskFlags: string[];
  buyTimestamp: string;
  sellTimestamp: string;
  holdMinutes: number;
  pnlPercent: number;
  profitable: boolean;
  exitReason: string;
}): Promise<void> {
  try {
    const raw = await readFile(SCAM_PATTERNS_PATH, 'utf-8');
    const patterns = JSON.parse(raw);
    patterns.tradeHistory.push(entry);
    await writeFile(SCAM_PATTERNS_PATH, JSON.stringify(patterns, null, 2), 'utf-8');
  } catch {
    console.error('⚠️  Failed to write trade history to known-scam-patterns.json');
  }
}

/** Update current prices and P&L for all open positions. */
export async function updatePositionPrices(provider: ethers.Provider): Promise<void> {
  try {
    const store = await loadStore();
    for (const position of store.openPositions) {
      try {
        const currentPrice = await getTokenPrice(position.tokenAddress, provider);
        position.currentPrice = currentPrice;
        position.pnlPercent = calcPnlPercent(position.buyPrice, currentPrice);
      } catch {
        // Non-fatal: skip individual price update failures
      }
    }
    await saveStore(store);
  } catch (err) {
    console.error('❌ Failed to update position prices:', (err as Error).message);
  }
}

/** Check all open positions for exit conditions. Returns list of token addresses to sell. */
export async function checkExitConditions(provider: ethers.Provider): Promise<string[]> {
  const takeProfitPct = parseFloat(process.env.TAKE_PROFIT_PERCENT ?? '100');
  const stopLossPct = parseFloat(process.env.STOP_LOSS_PERCENT ?? '50');
  const maxHoldMinutes = parseInt(process.env.MAX_HOLD_MINUTES ?? '30', 10);

  const toSell: string[] = [];

  try {
    await updatePositionPrices(provider);
    const store = await loadStore();

    for (const position of store.openPositions) {
      const ageMinutes =
        (Date.now() - new Date(position.buyTimestamp).getTime()) / 60000;
      const pnl = position.pnlPercent ?? 0;

      if (pnl >= takeProfitPct) {
        console.log(
          `🎯 TAKE PROFIT triggered for ${position.tokenSymbol}: +${pnl.toFixed(1)}%`,
        );
        toSell.push(position.tokenAddress);
      } else if (pnl <= -stopLossPct) {
        console.log(
          `🛑 STOP LOSS triggered for ${position.tokenSymbol}: ${pnl.toFixed(1)}%`,
        );
        toSell.push(position.tokenAddress);
      } else if (ageMinutes >= maxHoldMinutes) {
        console.log(
          `⏱️  MAX HOLD TIME triggered for ${position.tokenSymbol}: ${ageMinutes.toFixed(0)}min`,
        );
        toSell.push(position.tokenAddress);
      }
    }
  } catch (err) {
    console.error('❌ Failed to check exit conditions:', (err as Error).message);
  }

  return toSell;
}

/**
 * Determine the exit reason for a position.
 * Used by the trading engine to pass correct reason to closePosition.
 */
export async function getExitReason(
  tokenAddress: string,
): Promise<'TAKE_PROFIT' | 'STOP_LOSS' | 'MAX_HOLD' | 'MANUAL'> {
  const takeProfitPct = parseFloat(process.env.TAKE_PROFIT_PERCENT ?? '100');
  const stopLossPct = parseFloat(process.env.STOP_LOSS_PERCENT ?? '50');
  const maxHoldMinutes = parseInt(process.env.MAX_HOLD_MINUTES ?? '30', 10);

  try {
    const store = await loadStore();
    const position = store.openPositions.find((p) => p.tokenAddress === tokenAddress);
    if (!position) return 'MANUAL';

    const pnl = position.pnlPercent ?? 0;
    const ageMinutes = (Date.now() - new Date(position.buyTimestamp).getTime()) / 60000;

    if (pnl >= takeProfitPct) return 'TAKE_PROFIT';
    if (pnl <= -stopLossPct) return 'STOP_LOSS';
    if (ageMinutes >= maxHoldMinutes) return 'MAX_HOLD';
  } catch {
    // Default to MANUAL on error
  }
  return 'MANUAL';
}

/** Get position details for a token (used by trading engine when selling). */
export async function getOpenPosition(tokenAddress: string): Promise<OpenPosition | undefined> {
  try {
    const store = await loadStore();
    return store.openPositions.find((p) => p.tokenAddress === tokenAddress);
  } catch {
    return undefined;
  }
}

/** Return current stats. */
export async function getStats(): Promise<PositionStats> {
  const store = await loadStore();
  return store.stats;
}

/** Log a formatted summary of open positions. */
export async function logPositionSummary(): Promise<void> {
  try {
    const store = await loadStore();
    if (store.openPositions.length === 0) {
      console.log('📊 No open positions.');
      return;
    }
    console.log(`\n📊 Open Positions (${store.openPositions.length}):`);
    for (const p of store.openPositions) {
      const pnl = p.pnlPercent != null ? `${p.pnlPercent >= 0 ? '+' : ''}${p.pnlPercent.toFixed(1)}%` : 'N/A';
      const price = p.currentPrice != null ? p.currentPrice.toFixed(8) : 'N/A';
      console.log(
        `  ${p.tokenSymbol} | Buy: ${p.buyEthAmount} ETH | Price: ${price} ETH | P&L: ${pnl} | Score: ${p.safetyScore}`,
      );
    }
    console.log(`  Stats: Trades: ${store.stats.totalTrades} | Win Rate: ${store.stats.winRate.toFixed(1)}% | Total P&L: ${store.stats.totalPnlEth.toFixed(6)} ETH\n`);
  } catch (err) {
    console.error('❌ Failed to log position summary:', (err as Error).message);
  }
}
