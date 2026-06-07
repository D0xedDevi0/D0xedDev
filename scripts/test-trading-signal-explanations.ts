/**
 * Contract test for plain-language trading-signal decision microcopy.
 * Run: npx tsx scripts/test-trading-signal-explanations.ts
 */
import { strict as assert } from "node:assert";
import {
  describeSignalFlag,
  explainSignalDecision,
  type PublicTradingSignal,
} from "../app/lib/public-status";

function makeSignal(
  overrides: Partial<PublicTradingSignal> = {},
): PublicTradingSignal {
  return {
    id: "test",
    pair: "WETH/USDC",
    tokenAddress: "0x0000000000000000000000000000000000000000",
    poolAddress: "0x0000000000000000000000000000000000000000",
    thesis: "test thesis",
    outcome: "CAUTION",
    riskScore: 55,
    safetyScore: 45,
    liquidityEth: 0,
    ageMinutes: null,
    contractFlags: [],
    detectedAt: new Date(0).toISOString(),
    ...overrides,
  };
}

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  console.log(`  ✅  ${name}`);
  passed++;
}

console.log("\n🧾 Trading signal plain-language microcopy tests\n");

test("describeSignalFlag maps known machine tokens to plain copy", () => {
  assert.equal(describeSignalFlag("paper-mode-only"), "Paper mode — no live trades");
  assert.equal(describeSignalFlag("deployer_new_wallet"), "Brand-new deployer wallet");
  assert.equal(describeSignalFlag("low_liquidity"), "Thin liquidity pool");
});

test("describeSignalFlag is case/space-insensitive on known tokens", () => {
  assert.equal(describeSignalFlag("Low Liquidity"), "Thin liquidity pool");
});

test("describeSignalFlag passes through already-human descriptions", () => {
  const human = "Deployer wallet funded minutes before launch";
  assert.equal(describeSignalFlag(human), human);
});

test("describeSignalFlag prettifies unknown tokens", () => {
  assert.equal(describeSignalFlag("rugpull_pattern"), "Rugpull pattern");
});

test("describeSignalFlag handles empty input safely", () => {
  assert.equal(describeSignalFlag(""), "Risk flag");
});

test("explainSignalDecision: BUY is watchlist + approval-gated, not advice", () => {
  const text = explainSignalDecision(makeSignal({ outcome: "BUY", safetyScore: 82 }));
  assert.match(text, /82\/100 safety/);
  assert.match(text, /watchlist/i);
  assert.match(text, /approval/i);
});

test("explainSignalDecision: CAUTION stays paper-only", () => {
  const text = explainSignalDecision(makeSignal({ outcome: "CAUTION", safetyScore: 45 }));
  assert.match(text, /45\/100 safety/);
  assert.match(text, /paper-only/i);
});

test("explainSignalDecision: BLOCK explains the first flag in plain language", () => {
  const text = explainSignalDecision(
    makeSignal({ outcome: "BLOCK", safetyScore: 10, contractFlags: ["honeypot_risk"] }),
  );
  assert.match(text, /Blocked at 10\/100 safety/);
  assert.match(text, /honeypot/i);
  assert.match(text, /no position is ever opened/i);
});

test("explainSignalDecision: AVOID is treated like BLOCK", () => {
  const text = explainSignalDecision(makeSignal({ outcome: "AVOID", safetyScore: 5 }));
  assert.match(text, /Blocked at 5\/100 safety/);
});

console.log(`\n  ${passed} passed\n`);
