# Trading + Contract Readiness — 2026-06-05

## Scope

Read-only QA and dry-run hardening for DEVIO contracts and the trading-engine flywheel. No deploys, no signing, no live transactions.

## Contract QA Evidence

- Local compile gate: `npx hardhat compile`
- Local functional/security test gate: `npx hardhat test --show-stack-traces`
- Latest observed result: `342 passing`
- Prior rehearsal report path: `/opt/data/security-reports/base-sepolia-rehearsal-20260604T234157Z/`
- Prior rehearsal Hardhat exit: `0`

## Current Contract Readiness Status

Local contract behavior is green, but production/live readiness remains gated.

### Green

- Compile succeeds.
- Full Hardhat suite succeeds.
- Access-control, pause, emergency shutdown, risk manager, execution guard, multisig, token factory, staking, flywheel, treasury, fallback handler, badge, timelock, LP lock, governor, and handoff tests are covered in the passing suite.

### Blockers Before Perfect/Live Contracts

1. Independent audit/signoff still required before mainnet trust claims.
2. Slither/manual findings from `/opt/data/security-reports/base-sepolia-rehearsal-20260604T234157Z/` need explicit triage status before deployment.
3. Deployment parameters and owner/multisig addresses must be frozen in a reviewed manifest.
4. Base/Base Sepolia rehearsal must be repeated with real RPC credentials and archived logs.
5. Live execution remains blocked until Cody and Scott explicitly approve the exact deploy/transaction plan.

## Trading Engine Dry-Run Evidence

New regression contract:

```bash
npx tsx scripts/test-trading-engine-dry-run-contract.ts
```

Verified behavior:

- `TRADING_DRY_RUN=true` resolves to dry-run mode.
- Dry-run runtime uses `ethers.VoidSigner` with `PAPER_TRADING_WALLET_ADDRESS`.
- Dry-run runtime does not require `TRADING_WALLET_PRIVATE_KEY`.
- Dry-run runtime exposes `canSubmitLiveTransactions=false`.
- Buy-signal handler can be exercised deterministically with injected deps.
- Dry-run approved signal records one paper position via simulated executor result.

Additional gates run:

```bash
npx tsc --noEmit --target es2022 --module esnext --moduleResolution bundler --esModuleInterop --skipLibCheck skills/trading-engine/scripts/trading-engine.ts scripts/test-trading-engine-dry-run-contract.ts
npm test --prefix devio-x402-server -- trading-routes.test.ts
TRADING_DRY_RUN=true TRADING_KILL_SWITCH=true env -u TRADING_WALLET_PRIVATE_KEY npx tsx skills/trading-engine/scripts/start-engine.ts
```

No-private-key startup smoke with `TRADING_DRY_RUN=true`, `TRADING_KILL_SWITCH=false`, and dummy RPC reached the scanner using the paper wallet, then failed only on expected unauthenticated RPC 401. That proves the startup path no longer fails on missing trading private key in dry-run mode.

## Live Transaction Gates

Live trading/deployment remains disabled unless all gates below are satisfied in the same reviewed run:

1. `TRADING_DRY_RUN=false` is deliberately set for the command being executed.
2. `TRADING_KILL_SWITCH=false` is deliberately set and a rollback command is ready.
3. `TRADING_WALLET_PRIVATE_KEY` exists only in the execution environment, never in repo files/logs.
4. Trading wallet is different from `X402_PAYMENT_ADDRESS` and `ADMIN_WALLET`.
5. ETH-per-trade, slippage, max positions, daily-loss breaker, and safety-score limits are printed and approved.
6. Exact token/route/function calldata or engine command is shown before execution.
7. Cody gives explicit `APPROVE EXECUTION` for the exact live action.
8. Scott co-confirms high-risk contract/admin/live-transaction actions.
9. Preflight tests pass immediately before live execution.
10. Postflight receipt/hash, explorer link, and rollback/kill-switch state are archived.

Until then: paper mode only.
