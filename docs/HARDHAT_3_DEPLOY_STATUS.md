# Hardhat 3 — deployment migration status

_Last updated: 2026-06-08_

The Hardhat 3 + TypeScript migration (toolchain, tests, CI, and the core
deployment modules) is **merged and live**. This doc tracks the one remaining
slice — the deployment/verification scripts that still use the pre-Hardhat-3
`hardhat run` + implicit Hardhat globals (`ethers` / `hre.*`) style and are
therefore **non-functional under Hardhat 3** until rewired.

## ✅ Migrated & CI-validated

- Toolchain: Hardhat 3.8 + `@nomicfoundation/hardhat-toolbox-mocha-ethers`,
  TypeScript config/tests, CI on Node 22.13.
- All 10 contract test suites (`devio-contracts/test/*.test.ts`).
- **Ignition deployment modules** (`devio-contracts/ignition/modules/`):
  `Devio` (token + vesting), `Anchor`, `Badge`, `Staking`, `Governance`
  (Timelock + Governor + role wiring).
- **CI dry-run**: `test/ignition-modules.test.ts` deploys every module against
  the in-process network on each `hardhat test` run.
- HH3 `verify` config (Etherscan V2) in `hardhat.config.ts`.
- npm scripts repointed to Ignition: `contracts:deploy:{devio, devio:testnet,
  anchor, badge, staking, governance}`.

These deploy paths work under Hardhat 3 today.

## ⛔ Not yet migrated (still uses `hardhat run` + implicit Hardhat globals → fails on HH3)

| Area | Files | Entry point |
|------|-------|-------------|
| Uniswap V3 pool | `scripts/deploy-uniswap-pool.js`, `scripts/deploy-uniswap-pool-budget.js` | `npm run contracts:deploy:pool` |
| Flywheel | `devio-contracts/scripts/deploy-flywheel.js` | (referenced in `.env.example`) |
| Full-launch orchestrators | `scripts/deploy-mainnet.sh`, `scripts/go-live.sh`, `devio-contracts/scripts/deploy-all.js` | `npm run mainnet:launch`, `npm run contracts:deploy:all` |
| Verification | `devio-contracts/scripts/verify-contracts.js` + the "Run verification script" step in `.github/workflows/verify-contracts.yml` | `npm run contracts:verify` |
| Superseded legacy deploy scripts (still present, referenced by the above + docs) | `scripts/deploy-devio.js`, `scripts/deploy-anchor.js`, `devio-contracts/scripts/{deploy-devio.js, deploy-devio-final.js, deploy-devio-fixed.js, deploy-staking.js, deploy-governor.js, deploy.js}` | — |

### Why these weren't included in the migration
- **Uniswap pool / Flywheel** deploy against **external mainnet addresses**
  (Uniswap factory, Aerodrome router), so they can't be exercised by the
  in-process CI dry-run that validates the other modules.
- The **legacy scripts are load-bearing**: `scripts/deploy-mainnet.sh` (run by
  `npm run mainnet:launch`) chains `deploy-devio-final.js`, `deploy-governor.js`,
  `deploy-staking.js`, **and** `deploy-uniswap-pool.js`, so they can't simply be
  deleted without first rewiring the launch path (which itself needs the
  Uniswap/Flywheel modules above).

### ⚠️ Practical impact
`npm run mainnet:launch`, `contracts:deploy:pool`, `contracts:deploy:all`, and
`contracts:verify` are **broken under Hardhat 3** and must not be relied on for a
mainnet launch until the rewire below is done. The per-contract Ignition deploys
(devio/anchor/badge/staking/governance) are the supported path in the meantime.

### Stale runbook references
These docs still show the old `npx hardhat run scripts/deploy-*.js` commands and
should be updated as part of the rewire: `README.md`, `docs/CONTRACTS.md`,
`docs/TOKEN_LAUNCH.md`, `docs/GO_LIVE.md`, `docs/HANDOFF.md`,
`docs/CHAIN_ANCHORING.md`, `docs/TOKENOMICS.md`, `docs/MEMORY.md`,
`docs/TODO.md`.

## 🔜 Path to finish (a dedicated, testnet-rehearsed PR)

1. Add Ignition modules for the **Uniswap V3 pool** and **Flywheel** (parameterize
   the external factory/router/token addresses).
2. Rewire `deploy-mainnet.sh`, `go-live.sh`, and `deploy-all.js` (or replace
   `deploy-all.js` with a composite Ignition module) to `hardhat ignition deploy`.
3. Port `verify-contracts.js` to Hardhat 3 (or replace it with `hardhat verify` /
   `hardhat ignition verify`); re-enable the verify workflow step.
4. Update the stale runbook docs above to the Ignition commands.
5. Delete the superseded legacy deploy scripts once nothing references them.
6. **Rehearse the full launch on Base Sepolia** before touching mainnet — none of
   this can be validated by the in-process CI dry-run.
