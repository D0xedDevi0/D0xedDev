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
| `contract_unverified`  | HIGH     | Contract source not verified on Basescan (suppressed for B20 — see below) |
| `mint_function`        | HIGH     | Active unrestricted `mint()` function present — infinite mint rug vector |
| `deployer_new_wallet`  | HIGH     | Deployer wallet is less than 7 days old |
| `deployer_high_balance`| MEDIUM   | Deployer holds >20% of total supply — dump risk |
| `holder_concentration` | HIGH/MEDIUM | Top 10 holders own >80% (HIGH) or 60–80% (MEDIUM) of supply |
| `low_liquidity`        | HIGH/MEDIUM | Initial liquidity <0.5 ETH (HIGH) or <1 ETH (MEDIUM) |
| `honeypot`             | CRITICAL | Simulated sell fails — tokens cannot be sold |
| `upgradeable_proxy`    | MEDIUM   | Contract uses upgradeable proxy pattern — logic can be swapped post-launch |
| `b20_issuer_seize`     | CRITICAL | B20: `SEIZE_EXEMPT_POLICY` configured — issuer can reassign a holder's balance (`seizeWithMemo`) |
| `b20_transfer_paused`  | CRITICAL | B20: `TRANSFER` feature paused — holders cannot exit until the issuer unpauses |
| `b20_transfer_gated`   | HIGH     | B20: allowlist/union policy on a transfer scope — only authorized accounts can move the token |
| `b20_uncapped_supply`  | HIGH     | B20: no supply cap (`type(uint128).max` sentinel) — mint is unbounded for `MINT_ROLE` |
| `b20_feature_paused`   | MEDIUM   | B20: MINT/BURN/SEIZE paused — bounded issuer control over specific operations |
| `b20_rebase_multiplier`| MEDIUM   | B20: `multiplier() != 1e18` — balances are rebase-scaled by a changeable operator value |

## B20 / Cobalt — Base native tokens (added 2026-09-30)

**B20 is not an ERC-20 contract.** Since the Beryl upgrade (mainnet 2026-06-25) it is Base's
chain-native token standard, implemented as **Rust precompiles**: no deployed bytecode, no
explorer source, and a built-in issuer toolkit (roles, mint/burn, granular pause, transfer
policies, supply cap, memos, `permit`). Cobalt (mainnet 2026-09-30) added `seizeWithMemo`,
composite (UNION / INTERSECT) policies, and scheduled multiplier updates.

Three consequences for this detector:

1. **`checkContractVerified` false-positives on B20.** A precompile has no source to verify, so
   the ERC-20 rule would spend 25 points on a token that is behaving exactly as designed.
   `analyzeToken()` now detects B20 first and suppresses both `contract_unverified` and
   `upgradeable_proxy` for it.
2. **The issuer powers are readable before entry** — so they are scored explicitly instead of
   being guessed. `scripts/b20-cobalt.ts` reads them from the precompiles:
   - `B20Factory.isB20(token)` — `0xB20f000000000000000000000000000000000000`
   - token `policyId(bytes32 scope)` for the six scopes, plus `pausedFeatures()`,
     `multiplier()`, `supplyCap()`
   - `PolicyRegistry.isAuthorized(policyId, account)` — `0x8453000000000000000000000000000000000002`
   Token addresses derive as `[10-byte B20 prefix][1-byte variant][9-byte hash]` ⇒ always `0xB200…`
   (the factory is the only `0xB20f…` address).
3. **Seizure is inverted from intuition.** A holder is seizable only while
   `SEIZE_EXEMPT_POLICY` *denies* them; the default (`ALWAYS_ALLOW`, id `0`) denies nobody and so
   leaves seizure completely unreachable. "Scope configured" ⇒ at least some holders are
   seizable. `checkSeizureExposure(token, accounts, provider)` answers the sharper question —
   *is this specific wallet seizable* — by calling `isAuthorized` per account.

**No false accusations on an RPC gap:** an unreachable factory yields `available: false` and
**zero** flags, never a guess.

### Hard veto in the trading engine

The aggregate score is the wrong gate here: an uncapped, otherwise-clean B20 scores 75/100 while
still letting the issuer freeze transfers or seize a balance. `skills/trading-engine/scripts/risk-guard.ts`
therefore vetoes `honeypot`, `b20_issuer_seize`, `b20_transfer_paused`, and `b20_transfer_gated`
outright, **regardless of score**, before the executor sees the signal. Opt out explicitly with
`ALLOW_ISSUER_CONTROLLED_TOKENS=true` (non-default).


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
# ERC-20 / generic token scan
npx tsx skills/scam-detector/scripts/test-analyzer.ts <tokenAddress>

# B20 / Cobalt suite (offline assertions; add --live for Base mainnet reads)
npx tsx skills/scam-detector/scripts/test-b20-cobalt.ts
npx tsx skills/scam-detector/scripts/test-b20-cobalt.ts --live
# or: npm run test:b20-cobalt
```

## Status

- **Phase 1** (current): Rule-based engine — no ML, pure TypeScript onchain checks.
- **Phase 1.1**: B20 / Cobalt native-token inspection (issuer powers + hard veto).
- **Phase 3**: ML model trained on real trade data collected in `data/known-scam-patterns.json`.

## Files

```
skills/scam-detector/
├── SKILL.md                          ← This file
├── scripts/
│   ├── risk-flags.ts                 ← Types, scoring, and rule engine
│   ├── onchain-analyzer.ts           ← Fetches onchain data, runs checks
│   ├── b20-cobalt.ts                 ← B20 precompile inspection + issuer-power flags
│   ├── test-analyzer.ts              ← CLI test runner
│   └── test-b20-cobalt.ts            ← B20 suite (offline + --live mainnet)
└── data/
    └── known-scam-patterns.json      ← Seed data; grows with Phase 2 trade history
```

## Pitfall: ethers batch calls to public Base RPC

`ethers.JsonRpcProvider` batches overlapping calls into a JSON-RPC array, which
`mainnet.base.org` (and several other free endpoints) **rejects** — every read silently returns
`null`, so the analyzer looks like it is "degrading gracefully" while actually reading nothing.
Use `createBaseProvider()` from `onchain-analyzer.ts` (`batchMaxCount: 1`) or pass
`BASE_RPC_URL` to an endpoint that supports batching.
