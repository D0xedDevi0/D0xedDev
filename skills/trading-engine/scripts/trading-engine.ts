/**
 * Trading Engine — Orchestrator
 * Ties together the scanner, executor, position manager, and risk guard.
 */

import { ethers } from 'ethers';
import { startScanner, TradeSignal } from './token-scanner.js';
import { buyToken, sellToken } from './trade-executor.js';
import {
  openPosition,
  closePosition,
  checkExitConditions,
  updatePositionPrices,
  logPositionSummary,
  getExitReason,
  getOpenPosition,
} from './position-manager.js';
import { validateTradeRisk } from './risk-guard.js';
import {
  isKilled,
  getKillSwitchStatus,
  checkCircuitBreakers,
  recordFailedTrade,
  recordSuccessfulTrade,
} from './kill-switch.js';

// ─── Kill-switch helpers ──────────────────────────────────────────────────────

/**
 * Synchronous env-var kill-switch.
 * Set TRADING_KILL_SWITCH=true (and optionally restart the process) to halt
 * all trading immediately. The check is re-evaluated on every scan and every
 * monitor tick so operators can flip it without a process restart when the
 * engine is run under PM2 with --update-env.
 */
function isKillSwitchActive(): boolean {
  return process.env.TRADING_KILL_SWITCH === 'true';
}

// ─── Startup banner ───────────────────────────────────────────────────────────

function printBanner(walletAddress: string): void {
  const isDryRun = process.env.TRADING_DRY_RUN !== 'false';
  const minScore = process.env.MIN_TRADE_SAFETY_SCORE ?? '65';
  const ethPerTrade = process.env.ETH_PER_TRADE ?? '0.01';
  const takeProfit = process.env.TAKE_PROFIT_PERCENT ?? '100';
  const stopLoss = process.env.STOP_LOSS_PERCENT ?? '50';
  const maxPositions = process.env.MAX_OPEN_POSITIONS ?? '3';
  const killSwitch = isKillSwitchActive() ? 'ACTIVE — all trading halted' : 'inactive';

  const mode = isDryRun ? 'DRY RUN (paper trading)' : '🔴 LIVE TRADING';
  const shortAddr = `${walletAddress.slice(0, 10)}...${walletAddress.slice(-8)}`;

  console.log(`
╔════════════════════════════════════════════════╗
║     D0xedDev Trading Engine v2.0.0             ║
║     Base Mainnet | Aerodrome DEX               ║
╠════════════════════════════════════════════════╣
║  Wallet: ${shortAddr.padEnd(38)} ║
║  Mode: ${mode.padEnd(39)} ║
║  Kill Switch: ${killSwitch.padEnd(32)} ║
║  Min Safety Score: ${(minScore + '/100').padEnd(27)} ║
║  ETH per trade: ${(ethPerTrade + ' ETH').padEnd(30)} ║
║  Take Profit: +${takeProfit}% | Stop Loss: -${(stopLoss + '%').padEnd(Math.max(1, 15 - takeProfit.length))} ║
║  Max Open Positions: ${maxPositions.padEnd(26)} ║
╚════════════════════════════════════════════════╝`);
}

// ─── Main export ──────────────────────────────────────────────────────────────

export async function startTradingEngine(): Promise<void> {
  // 0. Env-var kill-switch — bail out immediately before touching any resources
  if (isKillSwitchActive()) {
    console.log(`
╔════════════════════════════════════════════════╗
║  🛑 TRADING KILL SWITCH ACTIVE                 ║
║  All trading halted. Set TRADING_KILL_SWITCH   ║
║  to 'false' and restart to resume.             ║
╚════════════════════════════════════════════════╝`);
    return;
  }

  // 1. Setup provider and wallet
  const rpcUrl = `https://base-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`;
  const provider = new ethers.JsonRpcProvider(rpcUrl);

  const privateKey = process.env.TRADING_WALLET_PRIVATE_KEY;
  if (!privateKey) {
    throw new Error('TRADING_WALLET_PRIVATE_KEY is not set in environment variables.');
  }
  const wallet = new ethers.Wallet(privateKey, provider);

  // 🛡️ Wallet isolation check — trading wallet MUST be different from the payment
  // and admin wallets to prevent cross-contamination of funds and privileges.
  const normalizeAddress = (addr: string): string => addr.trim().toLowerCase();

  const tradingAddress = normalizeAddress(wallet.address);
  const paymentAddress = normalizeAddress(process.env.X402_PAYMENT_ADDRESS ?? '');
  const adminAddress = normalizeAddress(process.env.ADMIN_WALLET ?? '');

  if (paymentAddress && tradingAddress === paymentAddress) {
    throw new Error(
      '🛡️ SECURITY: Trading wallet MUST be different from X402_PAYMENT_ADDRESS. ' +
      'Using the same wallet for trading and payment receipt is a critical security risk.',
    );
  }
  if (adminAddress && tradingAddress === adminAddress) {
    throw new Error(
      '🛡️ SECURITY: Trading wallet MUST be different from ADMIN_WALLET. ' +
      'Isolate trading funds from admin operations.',
    );
  }

  // 2. Print startup banner
  printBanner(wallet.address);

  // 3. Position monitor loop — every 60 seconds
  const monitorInterval = setInterval(async () => {
    try {
      // Check env-var kill-switch first — skip the iteration but keep the loop alive
      // so operators can flip it back without restarting the process.
      if (isKillSwitchActive()) {
        console.log('[trading-engine] 🛑 Kill switch activated — skipping exit check');
        return;
      }

      // Check kill-switch before processing exits (allow sells, block new buys)
      const killed = await isKilled();
      if (killed) {
        console.log('🛑 [KILL-SWITCH] Position monitor running in sell-only mode — no new buys allowed.');
      }

      await updatePositionPrices(provider);
      const toSell = await checkExitConditions(provider);

      for (const tokenAddress of toSell) {
        const position = await getOpenPosition(tokenAddress);
        if (!position) continue;

        const exitReason = await getExitReason(tokenAddress);
        const result = await sellToken(position, wallet);

        if (result.success) {
          closePosition(tokenAddress, result, exitReason);
        }
      }

      await logPositionSummary();
    } catch (err) {
      console.error('❌ Monitor loop error:', (err as Error).message);
    }
  }, 60_000);

  // Ensure interval does not prevent process exit in tests
  if (monitorInterval.unref) monitorInterval.unref();

  // 4. Start scanner with buy signal callback
  startScanner(async (signal: TradeSignal) => {
    try {
      // Check env-var kill-switch BEFORE any async work
      if (isKillSwitchActive()) {
        console.log('[trading-engine] 🛑 Kill switch activated — skipping buy signal');
        return;
      }

      // Check kill-switch BEFORE processing any buy signal
      const killed = await isKilled();
      if (killed) {
        const status = await getKillSwitchStatus();
        console.log(`🛑 [KILL-SWITCH] Trading halted: ${status.reason} | Signal for ${signal.tokenAddress} blocked.`);
        return;
      }

      // Validate portfolio-level risk
      const riskCheck = await validateTradeRisk(signal, wallet, provider);
      if (!riskCheck.approved) {
        console.log(
          `🚧 Trade BLOCKED by risk guard: ${riskCheck.reason} | Balance: ${riskCheck.walletBalanceEth.toFixed(4)} ETH | Open positions: ${riskCheck.openPositionCount}`,
        );

        // Check circuit breakers using current P&L data
        await checkCircuitBreakers(riskCheck.dailyLossEth, 0);
        return;
      }

      // Execute buy
      const result = await buyToken(signal, wallet);
      if (result.success) {
        openPosition(signal, result);
        recordSuccessfulTrade();
        console.log(
          `📈 Position opened: ${result.tokenSymbol} | Tx: ${result.txHash}`,
        );
      } else {
        await recordFailedTrade();
      }
    } catch (err) {
      console.error('❌ onBuySignal handler error:', (err as Error).message);
      await recordFailedTrade();
    }
  });
}
