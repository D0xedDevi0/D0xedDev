import { strict as assert } from "node:assert";
import {
  FALLBACK_TRADING_SIGNAL_INTEL,
  hasTradingSignalIntelShape,
  normalizeTradingSignal,
  normalizeTradingSignalIntel,
  summarizeTradingSignals,
} from "../app/lib/public-status";

const rawSignals = [
  {
    tokenAddress: "0xTokenBuy000000000000000000000000000000000001",
    poolAddress: "0xPoolBuy000000000000000000000000000000000001",
    initialLiquidityEth: 12.5,
    safetyScore: 91,
    riskProfile: {
      recommendation: "BUY",
      flags: [{ description: "owner renounced", detected: false }],
    },
    detectedAt: "2026-05-15T10:00:00.000Z",
    outcome: "BUY",
  },
  {
    tokenAddress: "0xTokenBlock0000000000000000000000000000000001",
    poolAddress: "0xPoolBlock0000000000000000000000000000000001",
    initialLiquidityEth: 0.08,
    safetyScore: 18,
    riskProfile: {
      recommendation: "BLOCK",
      flags: [{ description: "low liquidity", detected: true }],
    },
    detectedAt: "2026-05-15T11:00:00.000Z",
    outcome: "BLOCK",
  },
  {
    tokenAddress: "0xTokenCaution00000000000000000000000000000001",
    poolAddress: "0xPoolCaution00000000000000000000000000000001",
    initialLiquidityEth: 1.2,
    safetyScore: 64,
    riskProfile: {
      recommendation: "CAUTION",
      flags: [
        { description: "new deployer", detected: true },
        { description: "tax unknown", detected: true },
      ],
    },
    detectedAt: "2026-05-15T12:00:00.000Z",
    outcome: "CAUTION",
  },
];

const normalized = rawSignals.map(normalizeTradingSignal);

assert.equal(normalized[0].pair, "WETH/USDC");
assert.equal(normalized[0].riskScore, 9);
assert.equal(normalized[0].thesis.includes("High-confidence"), true);
assert.equal(normalized[1].riskScore, 82);
assert.equal(normalized[1].contractFlags[0], "low liquidity");
assert.equal(normalized[2].contractFlags.length, 2);

const summary = summarizeTradingSignals(normalized);
assert.deepEqual(summary, {
  total: 3,
  buy: 1,
  caution: 1,
  block: 1,
  averageSafetyScore: 58,
  invalidatedSignals: 1,
});

const intel = normalizeTradingSignalIntel({
  timestamp: "2026-05-15T12:05:00.000Z",
  signals: rawSignals,
});
assert.equal(intel.mode, "paper");
assert.equal(intel.safety.killSwitchEnabled, true);
assert.equal(intel.safety.liveExecutionEnabled, false);
assert.equal(intel.signals.length, 3);
assert.equal(intel.performance.lessons.length >= 3, true);
assert.equal(hasTradingSignalIntelShape(intel), true);
assert.equal(hasTradingSignalIntelShape({ signals: [] }), false);
assert.equal(FALLBACK_TRADING_SIGNAL_INTEL.signals.length > 0, true);

console.log("trading signal contract checks passed");
