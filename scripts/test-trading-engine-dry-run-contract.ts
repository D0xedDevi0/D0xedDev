import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ethers } from "ethers";

import {
  createTradingRuntime,
  handleBuySignal,
  isTradingDryRun,
  PAPER_TRADING_WALLET_ADDRESS,
} from "../skills/trading-engine/scripts/trading-engine.ts";
import type { TradeSignal } from "../skills/trading-engine/scripts/token-scanner.ts";

const previousEnv = {
  TRADING_DRY_RUN: process.env.TRADING_DRY_RUN,
  TRADING_WALLET_PRIVATE_KEY: process.env.TRADING_WALLET_PRIVATE_KEY,
  ALCHEMY_API_KEY: process.env.ALCHEMY_API_KEY,
  TRADING_KILL_SWITCH: process.env.TRADING_KILL_SWITCH,
};

function restoreEnv() {
  for (const [key, value] of Object.entries(previousEnv)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

async function main() {
  try {
    process.env.TRADING_DRY_RUN = "true";
    process.env.TRADING_KILL_SWITCH = "false";
    process.env.ALCHEMY_API_KEY = ["contract", "test", "no", "network"].join("-");
    delete process.env.TRADING_WALLET_PRIVATE_KEY;

    assert.equal(isTradingDryRun(), true, "TRADING_DRY_RUN=true should force paper mode");

    const runtime = createTradingRuntime({
      provider: new ethers.JsonRpcProvider("http://127.0.0.1:8545"),
    });

    assert.equal(
      runtime.wallet.address,
      PAPER_TRADING_WALLET_ADDRESS,
      "dry-run should use the deterministic paper wallet address",
    );
    assert.equal(
      runtime.canSubmitLiveTransactions,
      false,
      "dry-run runtime must not be capable of live tx submission",
    );
    assert.equal(
      runtime.mode,
      "dry-run",
      "runtime should expose dry-run mode for startup banners and audits",
    );

    const signal: TradeSignal = {
      tokenAddress: "0x000000000000000000000000000000000000dEaD",
      poolAddress: "0x000000000000000000000000000000000000bEEF",
      initialLiquidityEth: 1.5,
      safetyScore: 92,
      riskProfile: {
        tokenAddress: "0x000000000000000000000000000000000000dEaD",
        safetyScore: 92,
        riskLevel: "SAFE",
        recommendation: "BUY",
        flags: [],
        warnings: [],
        analyzedAt: "2026-06-07T00:00:00.000Z",
      },
      detectedAt: "2026-06-07T00:00:00.000Z",
    };

    let validated = false;
    let bought = false;
    let opened = false;
    let recordedSuccess = false;

    await handleBuySignal(signal, runtime, {
      isKilled: async () => false,
      getKillSwitchStatus: async () => ({ killed: false, reason: "", killedAt: "", killedBy: "" }),
      validateTradeRisk: async (_signal, wallet, _provider) => {
        validated = true;
        assert.equal(wallet.address, PAPER_TRADING_WALLET_ADDRESS);
        return {
          approved: true,
          reason: "paper-approved",
          walletBalanceEth: 99,
          openPositionCount: 0,
          dailyLossEth: 0,
        };
      },
      buyToken: async (_signal, wallet) => {
        bought = true;
        assert.equal(wallet.address, PAPER_TRADING_WALLET_ADDRESS);
        assert.equal(runtime.canSubmitLiveTransactions, false);
        return {
          success: true,
          txHash: "DRY_RUN_SIMULATED",
          tokenAddress: signal.tokenAddress,
          tokenSymbol: "PAPER",
          type: "BUY",
          ethAmount: 0.01,
          tokenAmount: 100,
          timestamp: "2026-06-07T00:00:01.000Z",
        };
      },
      openPosition: (_signal, result) => {
        opened = true;
        assert.equal(result.txHash, "DRY_RUN_SIMULATED");
      },
      recordSuccessfulTrade: () => {
        recordedSuccess = true;
      },
      recordFailedTrade: async () => {
        assert.fail("paper-approved buy signal should not record a failed trade");
      },
      checkCircuitBreakers: async () => {
        assert.fail("approved paper trade should not trip circuit breakers");
      },
    });

    assert.equal(validated, true, "paper buy handler should still validate risk");
    assert.equal(bought, true, "paper buy handler should execute injected dry-run buy path");
    assert.equal(opened, true, "paper buy handler should open simulated position");
    assert.equal(recordedSuccess, true, "paper buy handler should record success path");

    process.env.TRADING_DRY_RUN = "false";
    delete process.env.TRADING_WALLET_PRIVATE_KEY;
    assert.throws(
      () => createTradingRuntime({ provider: new ethers.JsonRpcProvider("http://127.0.0.1:8545") }),
      /TRADING_WALLET_PRIVATE_KEY is not set/,
      "live mode must remain private-key gated",
    );

    const source = readFileSync("skills/trading-engine/scripts/trading-engine.ts", "utf-8");
    assert.match(source, /new ethers\.VoidSigner\(PAPER_TRADING_WALLET_ADDRESS, provider\)/);
    assert.match(source, /canSubmitLiveTransactions: false/);
    assert.match(source, /TRADING_WALLET_PRIVATE_KEY is not set/);

    console.log("trading engine dry-run contract checks passed");
  } finally {
    restoreEnv();
  }
}

main().catch((error) => {
  restoreEnv();
  console.error(error);
  process.exit(1);
});
