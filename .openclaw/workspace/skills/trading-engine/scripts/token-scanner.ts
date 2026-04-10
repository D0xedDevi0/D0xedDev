/**
 * Trading Engine — Token Scanner
 * Watches Aerodrome Factory for new pool events on Base Mainnet.
 * When a WETH or USDC pool is detected, runs the scam detector and
 * emits a TradeSignal if the token passes analysis.
 */

import { ethers } from 'ethers';
import { readFile, writeFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { analyzeToken } from '../../scam-detector/scripts/onchain-analyzer.js';
import { TokenRiskProfile } from '../../scam-detector/scripts/risk-flags.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ─── Addresses ────────────────────────────────────────────────────────────────

const AERODROME_FACTORY = '0x420DD381b31aEf6683db6B902084cB0FFECe40Da';
const WETH = '0x4200000000000000000000000000000000000006';
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';

// ─── ABIs ─────────────────────────────────────────────────────────────────────

const FACTORY_ABI = [
  'event PoolCreated(address indexed token0, address indexed token1, bool indexed stable, address pool, uint256 allPoolsLength)',
];

const POOL_ABI = [
  'function getReserves() view returns (uint256 reserve0, uint256 reserve1, uint256 blockTimestampLast)',
];

const OWNER_ABI = [
  'function owner() view returns (address)',
];

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TradeSignal {
  tokenAddress: string;
  poolAddress: string;
  deployerAddress?: string;
  initialLiquidityEth: number;
  safetyScore: number;
  riskProfile: TokenRiskProfile;
  detectedAt: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const SIGNALS_LOG_PATH = resolve(__dirname, '../data/signals-log.json');

async function appendSignalLog(signal: TradeSignal & { outcome: string }): Promise<void> {
  try {
    const raw = await readFile(SIGNALS_LOG_PATH, 'utf-8');
    const store: { signals: typeof signal[] } = JSON.parse(raw);
    store.signals.push(signal);
    // Keep only last 100
    if (store.signals.length > 100) {
      store.signals = store.signals.slice(-100);
    }
    await writeFile(SIGNALS_LOG_PATH, JSON.stringify(store, null, 2), 'utf-8');
  } catch {
    // Non-fatal: log file write failure should not crash scanner
    console.error('⚠️  Failed to write signals log.');
  }
}

// ─── Main export ──────────────────────────────────────────────────────────────

/**
 * Start the token scanner. Listens for new Aerodrome pools on Base Mainnet.
 * @param onBuySignal Callback invoked when a token passes all safety checks.
 */
export function startScanner(onBuySignal: (signal: TradeSignal) => void): void {
  const rpcUrl = `https://base-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`;
  const provider = new ethers.JsonRpcProvider(rpcUrl);

  const factory = new ethers.Contract(AERODROME_FACTORY, FACTORY_ABI, provider);

  console.log('🔭 Token Scanner started — watching Aerodrome Factory for new pools...');

  factory.on(
    'PoolCreated',
    async (
      token0: string,
      token1: string,
      _stable: boolean,
      pool: string,
    ) => {
      try {
        // Determine the "new" token (not WETH, not USDC)
        const knownTokens = new Set([WETH.toLowerCase(), USDC.toLowerCase()]);
        const t0Lower = token0.toLowerCase();
        const t1Lower = token1.toLowerCase();

        const involvesPair = knownTokens.has(t0Lower) || knownTokens.has(t1Lower);
        if (!involvesPair) return; // Only care about WETH or USDC pools

        const newToken = knownTokens.has(t0Lower) ? token1 : token0;

        // Fetch deployer via owner()
        let deployerAddress: string | undefined;
        try {
          const tokenWithOwner = new ethers.Contract(newToken, OWNER_ABI, provider);
          deployerAddress = await tokenWithOwner.owner();
        } catch {
          // owner() not present — that's fine
        }

        // Fetch initial ETH liquidity from pool reserves
        let initialLiquidityEth = 0;
        try {
          const poolContract = new ethers.Contract(pool, POOL_ABI, provider);
          const [reserve0, reserve1]: [bigint, bigint] = await poolContract.getReserves();

          // The WETH reserve is whichever token slot contains WETH
          const wethIsToken0 = token0.toLowerCase() === WETH.toLowerCase();
          const wethReserve = wethIsToken0 ? reserve0 : reserve1;
          initialLiquidityEth = parseFloat(ethers.formatEther(wethReserve));
        } catch {
          // Non-fatal — liquidity check handled by scam detector
        }

        // Run scam analysis
        const riskProfile = await analyzeToken(newToken, {
          poolAddress: pool,
          deployerAddress,
          liquidityEth: initialLiquidityEth,
        });

        const signal: TradeSignal = {
          tokenAddress: newToken,
          poolAddress: pool,
          deployerAddress,
          initialLiquidityEth,
          safetyScore: riskProfile.safetyScore,
          riskProfile,
          detectedAt: new Date().toISOString(),
        };

        const { recommendation } = riskProfile;
        const topFlag = riskProfile.flags.find((f) => f.detected)?.description ?? 'unknown risk';

        if (recommendation === 'BLOCK' || recommendation === 'AVOID') {
          console.log(`🚫 BLOCKED: ${newToken} — ${topFlag}`);
          await appendSignalLog({ ...signal, outcome: recommendation });
          return;
        }

        if (recommendation === 'CAUTION') {
          console.log(
            `⚠️  CAUTION: ${newToken} — Safety Score: ${riskProfile.safetyScore}/100`,
          );
          await appendSignalLog({ ...signal, outcome: 'CAUTION' });
          return;
        }

        // recommendation === 'BUY'
        console.log(
          `✅ SIGNAL: ${newToken} — Safety Score: ${riskProfile.safetyScore}/100 — Passing to executor`,
        );
        await appendSignalLog({ ...signal, outcome: 'BUY' });

        const isDryRun = process.env.TRADING_DRY_RUN !== 'false';
        if (isDryRun) {
          console.log(`📋 DRY RUN: Signal logged but onBuySignal callback NOT called.`);
          return;
        }

        onBuySignal(signal);
      } catch (err) {
        console.error(`❌ Scanner error processing pool ${pool}:`, (err as Error).message);
      }
    },
  );
}
