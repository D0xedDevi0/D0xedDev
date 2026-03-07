# contracts/ — Deprecated Source Location

> 🟦 **yo fam** — this directory is a legacy copy and is **no longer the canonical source of truth** for D0xedDev smart contracts.

## 📍 Canonical contract source

All Solidity contracts live in **[`devio-contracts/contracts/`](../devio-contracts/contracts/)**.

That's the Hardhat project with:
- compile scripts (`npx hardhat compile`)
- deploy scripts (`devio-contracts/scripts/`)
- unit tests (`devio-contracts/test/`)
- `hardhat.config.js` (Solidity 0.8.26, optimizer on, Base Mainnet / Sepolia)

## 🤔 Why does this directory still exist?

Short answer: soft deprecation to avoid breaking any existing tooling that references `contracts/` directly.

The root-level files (`DEVIO.sol`, `DevioFlywheel.sol`, `DevioGovernor.sol`, `DevioStaking.sol`, `HandoffAnchor.sol`) are mirrors of the files in `devio-contracts/contracts/`. **Do not edit files here** — your changes will be overwritten or will silently diverge from the real source.

## ✅ What to do

| Task | Command |
|------|---------|
| Compile contracts | `cd devio-contracts && npx hardhat compile` |
| Run contract tests | `cd devio-contracts && npx hardhat test` |
| Deploy to Base Mainnet | `cd devio-contracts && npx hardhat run scripts/deploy.js --network base` |
| Deploy to Base Sepolia | `cd devio-contracts && npx hardhat run scripts/deploy.js --network baseSepolia` |

## 🗑️ Future cleanup

Once all tooling has been updated to reference `devio-contracts/contracts/` directly, this directory will be removed entirely. See the GitHub issue tracker for progress.
