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

export const PAPER_TRADING_WALLET_ADDRESS = '0x000000000000000000000000000000000000d0d0';

export interface TradingRuntime {
  readonly provider: ethers.JsonRpcProvider;
  readonly wallet: ethers.Wallet | ethers.VoidSigner;
  readonly isDryRun: boolean;
  readonly canSubmitLiveTransactions: boolean;
}

export interface TradingEngineDeps {
  validateTradeRisk: typeof validateTradeRisk;
  buyToken: typeof buyToken;
  openPosition: typeof openPosition;
  checkCircuitBreakers: typeof checkCircuitBreakers;
  recordFailedTrade: typeof recordFailedTrade;
  recordSuccessfulTrade: typeof recordSuccessfulTrade;
  isKilled: typeof isKilled;
  getKillSwitchStatus: typeof getKillSwitchStatus;
}

const defaultDeps: TradingEngineDeps = {
  validateTradeRisk,
  buyToken,
  openPosition,
  checkCircuitBreakers,
  recordFailedTrade,
  recordSuccessfulTrade,
  isKilled,
  getKillSwitchStatus,
};

const createdTradingRuntimes = new WeakSet<TradingRuntime>();

function markTradingRuntime(runtime: TradingRuntime): TradingRuntime {
  Object.freeze(runtime);
  createdTradingRuntimes.add(runtime);
  return runtime;
}

export function isTradingDryRun(): boolean {
  return process.env.TRADING_DRY_RUN !== 'false';
}

function buildProvider(): ethers.JsonRpcProvider {
  const rpcUrl = `https://base-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`;
  return new ethers.JsonRpcProvider(rpcUrl);
}

function buildPaperProvider(provider: ethers.JsonRpcProvider): ethers.JsonRpcProvider {
  const paperBalanceEth = process.env.TRADING_PAPER_BALANCE_ETH ?? '1';
  const paperBalanceWei = ethers.parseEther(paperBalanceEth);
  const paperProvider = buildProvider();
  const originalGetBalance = paperProvider.getBalance.bind(paperProvider);

  paperProvider.getBalance = async (address: string, blockTag?: ethers.BlockTag) => {
    if (address.toLowerCase() === PAPER_TRADING_WALLET_ADDRESS.toLowerCase()) {
      return paperBalanceWei;
    }
    return originalGetBalance(address, blockTag);
  };

  return paperProvider;
}

function assertWalletIsolation(walletAddress: string): void {
  const normalizeAddress = (addr: string): string => addr.trim().toLowerCase();

  const tradingAddress = normalizeAddress(walletAddress);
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
}

export async function createTradingRuntime(): Promise<TradingRuntime> {
  const provider = buildProvider();
  const isDryRun = isTradingDryRun();

  if (isDryRun) {
    const paperProvider = buildPaperProvider(provider);
    return markTradingRuntime({
      provider: paperProvider,
      wallet: new ethers.VoidSigner(PAPER_TRADING_WALLET_ADDRESS, paperProvider),
      isDryRun: true,
      canSubmitLiveTransactions: false,
    });
  }

  const signingMaterial = process.env.TRADING_WALLET_PRIVATE_KEY;
  if (!signingMaterial) {
    throw new Error('TRADING_WALLET_PRIVATE_KEY is not set in environment variables.');
  }

  const wallet = new ethers.Wallet(signingMaterial, provider);
  assertWalletIsolation(wallet.address);

  return markTradingRuntime({
    provider,
    wallet,
    isDryRun: false,
    canSubmitLiveTransactions: true,
  });
}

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
  const isDryRun = isTradingDryRun();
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

  // 1. Setup provider and signer. Dry-run uses a paper VoidSigner so rehearsals
  // never require or load a private key and cannot submit transactions.
  const runtime = await createTradingRuntime();

  // 2. Print startup banner
  printBanner(runtime.wallet.address);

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

      await updatePositionPrices(runtime.provider);
      const toSell = await checkExitConditions(runtime.provider);

      for (const tokenAddress of toSell) {
        const position = await getOpenPosition(tokenAddress);
        if (!position) continue;

        const exitReason = await getExitReason(tokenAddress);
        assertExecutionRuntime(runtime);
        const result = await sellToken(position, runtime.wallet as ethers.Wallet);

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
  startScanner(async (signal: TradeSignal) => handleBuySignal(signal, runtime));
}

function assertExecutionRuntime(runtime: TradingRuntime): void {
  if (!createdTradingRuntimes.has(runtime)) {
    throw new Error('Trading runtime must be created by createTradingRuntime().');
  }

  const envDryRun = isTradingDryRun();
  if (envDryRun !== runtime.isDryRun) {
    throw new Error('Trading runtime mode does not match TRADING_DRY_RUN.');
  }

  if (runtime.isDryRun) {
    if (runtime.canSubmitLiveTransactions) {
      throw new Error('Dry-run runtime must not be able to submit live transactions.');
    }
    if (!(runtime.wallet instanceof ethers.VoidSigner)) {
      throw new Error('Dry-run runtime must use an ethers.VoidSigner paper wallet.');
    }
    if (runtime.wallet.address.toLowerCase() !== PAPER_TRADING_WALLET_ADDRESS.toLowerCase()) {
      throw new Error('Dry-run runtime must use the configured paper trading wallet address.');
    }
    return;
  }

  if (!runtime.canSubmitLiveTransactions || !(runtime.wallet instanceof ethers.Wallet)) {
    throw new Error('Live trading runtime must use an isolated ethers.Wallet signer.');
  }
  assertWalletIsolation(runtime.wallet.address);
}

export async function handleBuySignal(
  signal: TradeSignal,
  runtime: TradingRuntime,
  deps: Partial<TradingEngineDeps> = {},
): Promise<void> {
  const engine = { ...defaultDeps, ...deps };

  try {
    assertExecutionRuntime(runtime);

    // Check env-var kill-switch BEFORE any async work
    if (isKillSwitchActive()) {
      console.log('[trading-engine] 🛑 Kill switch activated — skipping buy signal');
      return;
    }

    // Check kill-switch BEFORE processing any buy signal
    const killed = await engine.isKilled();
    if (killed) {
      const status = await engine.getKillSwitchStatus();
      console.log(`🛑 [KILL-SWITCH] Trading halted: ${status.reason} | Signal for ${signal.tokenAddress} blocked.`);
      return;
    }

    // Validate portfolio-level risk
    const riskCheck = await engine.validateTradeRisk(signal, runtime.wallet as ethers.Wallet, runtime.provider);
    if (!riskCheck.approved) {
      console.log(
        `🚧 Trade BLOCKED by risk guard: ${riskCheck.reason} | Balance: ${riskCheck.walletBalanceEth.toFixed(4)} ETH | Open positions: ${riskCheck.openPositionCount}`,
      );

      // Check circuit breakers using current P&L data
      await engine.checkCircuitBreakers(riskCheck.dailyLossEth, 0);
      return;
    }

    // Execute buy. In dry-run this is the executor's simulation path; in live
    // mode it is reachable only through createTradingRuntime's private-key path.
    const result = await engine.buyToken(signal, runtime.wallet as ethers.Wallet);
    if (result.success) {
      engine.openPosition(signal, result);
      engine.recordSuccessfulTrade();
      console.log(
        `📈 Position opened: ${result.tokenSymbol} | Tx: ${result.txHash}`,
      );
    } else {
      await engine.recordFailedTrade();
    }
  } catch (err) {
    console.error('❌ onBuySignal handler error:', (err as Error).message);
    await engine.recordFailedTrade();
  }
}
