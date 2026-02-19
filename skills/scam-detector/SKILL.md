# Scam Detector Skill

## Purpose

Rule-based + ML scam detection for new token launches on Base. Analyzes onchain features to produce a **safety score** (0–100) and a set of **risk flags** before any trade is executed by the trading agent.

## How It Works

1. The trading engine calls `analyzeToken(tokenAddress, options?)` before executing any buy.
2. The analyzer runs all available onchain checks (see below) in parallel.
3. Each check returns a `RiskFlag` with a severity level (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`).
4. A `safetyScore` is calculated by deducting points for each detected flag.
5. A `recommendation` (`BUY` / `CAUTION` / `AVOID` / `BLOCK`) is derived from the score.
6. If the safety score is below `MIN_TRADE_SAFETY_SCORE` (env var, default 65), the trade is **BLOCKED**.

## Risk Flags Detected

| Flag ID                | Severity | Description |
|------------------------|----------|-------------|
| `lp_not_locked`        | CRITICAL | LP tokens not locked — deployer can drain liquidity instantly |
| `contract_unverified`  | HIGH     | Contract source not verified on Basescan |
| `mint_function`        | HIGH     | Active unrestricted `mint()` function present — infinite mint rug vector |
| `deployer_new_wallet`  | HIGH     | Deployer wallet is less than 7 days old |
| `deployer_high_balance`| MEDIUM   | Deployer holds >20% of total supply — dump risk |
| `holder_concentration` | HIGH/MEDIUM | Top 10 holders own >80% (HIGH) or 60–80% (MEDIUM) of supply |
| `low_liquidity`        | HIGH/MEDIUM | Initial liquidity <0.5 ETH (HIGH) or <1 ETH (MEDIUM) |
| `honeypot`             | CRITICAL | Simulated sell fails — tokens cannot be sold |
| `upgradeable_proxy`    | MEDIUM   | Contract uses upgradeable proxy pattern — logic can be swapped post-launch |

## Integration

The trading engine calls the analyzer before any trade:

```typescript
import { analyzeToken } from '../scam-detector/scripts/onchain-analyzer.js';

const profile = await analyzeToken(tokenAddress, { poolAddress, deployerAddress });
if (profile.safetyScore < Number(process.env.MIN_TRADE_SAFETY_SCORE ?? 65)) {
  console.log(`🚫 Trade BLOCKED — safety score ${profile.safetyScore}/100`);
  return;
}
```

## CLI Test

```bash
npx tsx skills/scam-detector/scripts/test-analyzer.ts <tokenAddress>
```

## Status

- **Phase 1** (current): Rule-based engine — no ML, pure TypeScript onchain checks.
- **Phase 3**: ML model trained on real trade data collected in `data/known-scam-patterns.json`.

## Files

```
skills/scam-detector/
├── SKILL.md                          ← This file
├── scripts/
│   ├── risk-flags.ts                 ← Types, scoring, and rule engine
│   ├── onchain-analyzer.ts           ← Fetches onchain data, runs checks
│   └── test-analyzer.ts              ← CLI test runner
└── data/
    └── known-scam-patterns.json      ← Seed data; grows with Phase 2 trade history
```
