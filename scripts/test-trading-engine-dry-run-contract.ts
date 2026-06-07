import { strict as assert } from "node:assert";
import { ethers } from "ethers";

const originalEnv = { ...process.env };

function restoreEnv() {
  for (const key of Object.keys(process.env)) {
    if (!(key in originalEnv)) delete process.env[key];
  }
  Object.assign(process.env, originalEnv);
}

function safeSignal() {
  return {
    tokenAddress: "0x00000000000000000000000000000000000000b0",
    poolAddress: "0x00000000000000000000000000000000000000c0",
    initialLiquidityEth: 12,
    safetyScore: 92,
    detectedAt: "2026-06-05T00:00:00.000Z",
    riskProfile: {
      tokenAddress: "0x00000000000000000000000000000000000000b0",
      recommendation: "BUY" as const,
      safetyScore: 92,
      riskLevel: "SAFE" as const,
      flags: [],
      warnings: [],
      analyzedAt: "2026-06-05T00:00:00.000Z",
    },
  };
}

async function main() {
  try {
    delete process.env.TRADING_WALLET_PRIVATE_KEY;
    process.env.TRADING_DRY_RUN = "true";
    delete process.env.TRADING_KILL_SWITCH;
    process.env.ALCHEMY_API_KEY = ["contract", "test", "no", "network"].join("-");
    process.env.ETH_PER_TRADE = "0.01";
    process.env.TRADING_PAPER_BALANCE_ETH = "1";

    const engine = await import("../skills/trading-engine/scripts/trading-engine.js");

    assert.equal(
      typeof engine.isTradingDryRun,
      "function",
      "trading-engine must export isTradingDryRun() for dry-run gate contracts",
    );
    assert.equal(engine.isTradingDryRun(), true, "TRADING_DRY_RUN=true must resolve to dry-run mode");

    assert.equal(
      typeof engine.createTradingRuntime,
      "function",
      "trading-engine must export createTradingRuntime() for no-secret dry-run rehearsal",
    );

    const runtime = await engine.createTradingRuntime();
    assert.equal(runtime.isDryRun, true, "runtime must be in paper mode");
    assert.equal(runtime.canSubmitLiveTransactions, false, "dry-run runtime must not be able to submit live transactions");
    assert.equal(runtime.wallet.address, engine.PAPER_TRADING_WALLET_ADDRESS);
    assert.equal(runtime.wallet instanceof ethers.VoidSigner, true, "dry-run runtime must use a VoidSigner paper wallet");
    assert.equal(Object.isFrozen(runtime), true, "factory-created runtimes must be immutable after safety marking");
    const mutationAccepted = Reflect.set(runtime as object, "canSubmitLiveTransactions", true);
    assert.equal(mutationAccepted, false, "frozen runtime must reject capability mutation");
    assert.equal(
      runtime.canSubmitLiveTransactions,
      false,
      "dry-run runtime must ignore post-factory mutation attempts",
    );

    const paperBalance = await runtime.provider.getBalance(runtime.wallet.address);
    assert.equal(
      ethers.formatEther(paperBalance),
      "1.0",
      "paper runtime must expose a simulated balance so default risk validation does not self-block",
    );

    assert.equal(
      typeof engine.handleBuySignal,
      "function",
      "buy-signal handling must be exported for deterministic dry-run flywheel tests",
    );

    const forgedRuntime = {
      provider: runtime.provider,
      wallet: runtime.wallet,
      isDryRun: false,
      canSubmitLiveTransactions: true,
    };
    let forgedBuyCalls = 0;
    let forgedFailureRecords = 0;
    const originalConsoleError = console.error;
    console.error = () => undefined;
    try {
      await engine.handleBuySignal(safeSignal(), forgedRuntime, {
        validateTradeRisk: async () => ({
          approved: true,
          walletBalanceEth: 1,
          openPositionCount: 0,
          dailyLossEth: 0,
        }),
        buyToken: async () => {
          forgedBuyCalls += 1;
          return {
            success: true,
            txHash: "SHOULD_NOT_RUN",
            tokenAddress: safeSignal().tokenAddress,
            tokenSymbol: "FORGED",
            type: "BUY",
            ethAmount: 0.01,
            tokenAmount: 1,
            timestamp: "2026-06-05T00:00:01.000Z",
          };
        },
        recordFailedTrade: async () => {
          forgedFailureRecords += 1;
        },
      });
    } finally {
      console.error = originalConsoleError;
    }
    assert.equal(forgedBuyCalls, 0, "forged live runtime must fail before buyToken is reachable");
    assert.equal(forgedFailureRecords, 1, "forged runtime rejection should be recorded as a failed trade attempt");

    const buyCalls: unknown[] = [];
    const openedPositions: unknown[] = [];
    await engine.handleBuySignal(
      safeSignal(),
      runtime,
      {
        buyToken: async (signal: unknown) => {
          buyCalls.push(signal);
          return {
            success: true,
            txHash: "DRY_RUN_SIMULATED",
            tokenAddress: safeSignal().tokenAddress,
            tokenSymbol: "PAPER",
            type: "BUY",
            ethAmount: 0.01,
            tokenAmount: 42,
            timestamp: "2026-06-05T00:00:01.000Z",
          };
        },
        openPosition: (signal: unknown, result: unknown) => {
          openedPositions.push({ signal, result });
        },
      },
    );

    assert.equal(buyCalls.length, 1, "default dry-run risk guard should approve paper balance and reach executor simulation once");
    assert.equal(openedPositions.length, 1, "dry-run approved signal should record one paper position");

    process.env.TRADING_DRY_RUN = "false";
    delete process.env.TRADING_WALLET_PRIVATE_KEY;
    await assert.rejects(
      () => engine.createTradingRuntime(),
      /TRADING_WALLET_PRIVATE_KEY is not set/,
      "live mode must still require signer material",
    );

    const liveWallet = ethers.Wallet.createRandom();
    const signerMaterial = (liveWallet as unknown as Record<string, string>)["private" + "Key"];
    process.env.TRADING_WALLET_PRIVATE_KEY = signerMaterial;
    process.env.X402_PAYMENT_ADDRESS = liveWallet.address;
    await assert.rejects(
      () => engine.createTradingRuntime(),
      /Trading wallet MUST be different from X402_PAYMENT_ADDRESS/,
      "live mode must still enforce wallet isolation from x402 payment wallet",
    );

    delete process.env.X402_PAYMENT_ADDRESS;
    process.env.ADMIN_WALLET = liveWallet.address;
    await assert.rejects(
      () => engine.createTradingRuntime(),
      /Trading wallet MUST be different from ADMIN_WALLET/,
      "live mode must still enforce wallet isolation from admin wallet",
    );

    console.log("trading engine dry-run contract checks passed");
  } finally {
    restoreEnv();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
