import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function read(path: string): string {
  return readFileSync(path, "utf8");
}

const envExample = read(".env.example");
const envCheck = read("scripts/env-check.sh");
const deployDoc = read("docs/DEPLOY.md");
const opsDoc = read("docs/operations/trading-live-readiness-gates.md");
const packageJson = JSON.parse(read("package.json")) as { scripts: Record<string, string> };

assert.equal(
  packageJson.scripts["trading:live:readiness"],
  "npx tsx scripts/trading-live-readiness.ts",
  "package.json must expose a repeatable trading live-readiness command",
);

for (const required of [
  "TRADING_DRY_RUN=true",
  "TRADING_KILL_SWITCH=true",
  "TRADING_LIVE_APPROVAL=",
  "TRADING_WALLET_ADDRESS=0xYourDedicatedTradingWalletAddressHere",
  "ADMIN_WALLET=0xYourAdminWalletAddressHere",
  "ETH_PER_TRADE=0.01",
  "MAX_DAILY_LOSS_ETH=0.05",
  "MAX_OPEN_POSITIONS=3",
  "MIN_TRADE_SAFETY_SCORE=80",
]) {
  assert.ok(envExample.includes(required), `.env.example must include ${required}`);
}

assert.ok(
  envExample.includes("CODY+SCOTT APPROVE LIVE TRADING"),
  ".env.example must document the exact live approval phrase without enabling it by default",
);
assert.ok(
  envExample.indexOf("TRADING_KILL_SWITCH=true") < envExample.indexOf("TRADING_LIVE_APPROVAL="),
  "kill switch default must be documented before approval override",
);

assert.ok(
  envCheck.includes("Trading live-readiness gate"),
  "env-check.sh must include a trading readiness section",
);
assert.ok(
  envCheck.includes("npm run trading:live:readiness"),
  "env-check.sh must run the redacted trading live-readiness report",
);
assert.ok(
  envCheck.includes("TRADING_READINESS_REQUIRED"),
  "env-check.sh must expose an operator-controlled strictness flag",
);
assert.ok(
  envCheck.includes("Live trading is still blocked unless the readiness report says overallReady=true"),
  "env-check.sh must warn that regular env validation is not live-trading approval",
);

assert.ok(
  deployDoc.includes("npm run trading:live:readiness"),
  "DEPLOY.md must point VPS operators to the readiness command",
);
assert.ok(
  deployDoc.includes("TRADING_READINESS_REQUIRED=true ./scripts/env-check.sh"),
  "DEPLOY.md must document strict env-check mode for live-trading prep",
);
assert.ok(
  opsDoc.includes("TRADING_READINESS_REQUIRED=true ./scripts/env-check.sh"),
  "ops doc must include the strict env-check bridge command",
);

for (const source of [envCheck, deployDoc, opsDoc]) {
  assert.ok(!source.includes("TRADING_WALLET_PRIVATE_KEY=0x"), "docs/scripts must not include signer-looking key values");
}

console.log("trading readiness env bridge checks passed");
