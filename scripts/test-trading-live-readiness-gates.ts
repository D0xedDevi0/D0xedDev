import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  buildTradingLiveReadinessReport,
  LIVE_TRADING_APPROVAL_PHRASE,
} from "./trading-live-readiness.ts";

function withEnv<T>(env: Record<string, string | undefined>, fn: () => T): T {
  const previous = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(env)) {
    previous.set(key, process.env[key]);
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }

  try {
    return fn();
  } finally {
    for (const [key, value] of previous.entries()) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

const signerEnvKey = ["TRADING", "WALLET", "PRIVATE", "KEY"].join("_");
const signerValue = `0x${"1".repeat(64)}`;
const tradingWallet = "0x1111111111111111111111111111111111111111";
const x402Wallet = "0x2222222222222222222222222222222222222222";
const adminWallet = "0x3333333333333333333333333333333333333333";

withEnv(
  {
    TRADING_DRY_RUN: "false",
    TRADING_KILL_SWITCH: "true",
    TRADING_LIVE_APPROVAL: LIVE_TRADING_APPROVAL_PHRASE,
    [signerEnvKey]: signerValue,
    TRADING_WALLET_ADDRESS: tradingWallet,
    X402_PAYMENT_ADDRESS: x402Wallet,
    NEXT_PUBLIC_X402_PAYMENT_ADDRESS: x402Wallet,
    ADMIN_WALLET: adminWallet,
    BASE_RPC_URL: "https://mainnet.base.org",
    X402_NETWORK: "mainnet",
    ETH_PER_TRADE: "0.005",
    MAX_DAILY_LOSS_ETH: "0.02",
    MAX_OPEN_POSITIONS: "2",
    MIN_TRADE_SAFETY_SCORE: "85",
  },
  () => {
    const report = buildTradingLiveReadinessReport();

    assert.equal(report.mode, "live");
    assert.equal(report.canSubmitLiveTransactions, false, "kill-switch default-on must block live submissions");
    assert.equal(report.overallReady, false, "operator must flip kill-switch only after final live-fire approval");
    assert.equal(report.approval.exactPhraseRequired, LIVE_TRADING_APPROVAL_PHRASE);
    assert.equal(report.approval.liveApproved, true);
    assert.equal(report.secrets.signerConfigured, true);
    assert.equal(report.secrets.signerValueRedacted, "configured:redacted");
    assert.deepEqual(report.secrets.forbiddenEchoes, []);
    assert.equal(JSON.stringify(report).includes(signerValue), false, "readiness report must never echo signer material");
    assert.equal(report.walletIsolation.tradingWallet, "0x1111…1111");
    assert.equal(report.walletIsolation.x402PaymentWallet, "0x2222…2222");
    assert.equal(report.walletIsolation.adminWallet, "0x3333…3333");
    assert.equal(report.walletIsolation.isolated, true);
    assert.equal(report.riskLimits.ethPerTrade, 0.005);
    assert.equal(report.riskLimits.maxDailyLossEth, 0.02);
    assert.equal(report.riskLimits.maxOpenPositions, 2);
    assert.equal(report.riskLimits.minSafetyScore, 85);
    assert.equal(report.riskLimits.withinBounds, true);
    assert.ok(report.requiredChecks.every((check) => typeof check.id === "string" && typeof check.passed === "boolean"));
    assert.ok(report.blockers.some((blocker) => blocker.includes("TRADING_KILL_SWITCH")));
  },
);

withEnv(
  {
    TRADING_DRY_RUN: "false",
    TRADING_KILL_SWITCH: "false",
    TRADING_LIVE_APPROVAL: LIVE_TRADING_APPROVAL_PHRASE,
    [signerEnvKey]: signerValue,
    TRADING_WALLET_ADDRESS: tradingWallet,
    X402_PAYMENT_ADDRESS: x402Wallet,
    ADMIN_WALLET: adminWallet,
    BASE_RPC_URL: "https://mainnet.base.org",
    X402_NETWORK: "mainnet",
    ETH_PER_TRADE: "0.005",
    MAX_DAILY_LOSS_ETH: "0.02",
    MAX_OPEN_POSITIONS: "2",
    MIN_TRADE_SAFETY_SCORE: "85",
  },
  () => {
    const report = buildTradingLiveReadinessReport();

    assert.equal(report.chain.x402Network, "mainnet", "Base x402 production readiness uses X402_NETWORK=mainnet");
    assert.equal(report.canSubmitLiveTransactions, true, "mainnet x402 env must allow readiness after all live gates pass");
    assert.equal(report.overallReady, true);
    assert.deepEqual(report.blockers, []);
  },
);

withEnv(
  {
    TRADING_DRY_RUN: "false",
    TRADING_KILL_SWITCH: "false",
    TRADING_LIVE_APPROVAL: "APPROVE EXECUTION",
    [signerEnvKey]: signerValue,
    TRADING_WALLET_ADDRESS: x402Wallet,
    X402_PAYMENT_ADDRESS: x402Wallet,
    ADMIN_WALLET: adminWallet,
    BASE_RPC_URL: "https://mainnet.base.org",
    X402_NETWORK: "mainnet",
    ETH_PER_TRADE: "0.05",
    MAX_DAILY_LOSS_ETH: "0.5",
    MAX_OPEN_POSITIONS: "9",
    MIN_TRADE_SAFETY_SCORE: "60",
  },
  () => {
    const report = buildTradingLiveReadinessReport();

    assert.equal(report.canSubmitLiveTransactions, false);
    assert.equal(report.overallReady, false);
    assert.equal(report.approval.liveApproved, false, "near-miss approval phrase must not pass");
    assert.equal(report.walletIsolation.isolated, false, "trading wallet cannot equal x402 payment wallet");
    assert.equal(report.riskLimits.withinBounds, false, "unsafe caps must block readiness");
    assert.ok(report.blockers.some((blocker) => blocker.includes("approval phrase")));
    assert.ok(report.blockers.some((blocker) => blocker.includes("wallet isolation")));
    assert.ok(report.blockers.some((blocker) => blocker.includes("risk limits")));
  },
);

const packageJson = readFileSync("package.json", "utf-8");
assert.match(packageJson, /"trading:live:readiness":\s*"npx tsx scripts\/trading-live-readiness\.ts"/);
assert.match(packageJson, /"test:trading-live-readiness":\s*"npx tsx scripts\/test-trading-live-readiness-gates\.ts"/);

const source = readFileSync("scripts/trading-live-readiness.ts", "utf-8");
assert.match(source, /LIVE_TRADING_APPROVAL_PHRASE/);
assert.match(source, /configured:redacted/);
assert.doesNotMatch(source, /sendTransaction|contract\.deploy|writeContract|wallet\.send/i);

console.log("trading live readiness gate contract checks passed");
