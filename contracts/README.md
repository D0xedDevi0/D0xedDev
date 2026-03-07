# ⚠️ Deprecated — Use `devio-contracts/` Instead

> **Yo fam** 🟦 — these contract files are kept for reference only.
> The canonical, deployable, tested contracts live in [`devio-contracts/`](../devio-contracts/).
>
> - `baseline-originals/` — Original BaseLINE contracts (historical reference)
> - `devio/` — Devio-branded rewrites (migrated to `devio-contracts/contracts/`)
> - Root `.sol` files — Early drafts (canonical versions in `devio-contracts/contracts/`)
>
> **All new development, testing, and deployment must use `devio-contracts/`.** 🦞

## Why This Directory Exists

These files are preserved for audit trail and historical context. The `devio-contracts/` directory is the **Hardhat project** with:

- ✅ Compilation config (`hardhat.config.js`)
- ✅ Deployment scripts (`scripts/deploy-*.js`)
- ✅ Test suite (`test/`)
- ✅ Verified, deployable bytecode

## What NOT to Do

- ❌ Do NOT deploy contracts from this directory
- ❌ Do NOT edit `.sol` files here — edit the canonical versions in `devio-contracts/contracts/`
- ❌ Do NOT reference these files in deployment pipelines

## Migration Reference

| This directory | Canonical location |
|---|---|
| `DEVIO.sol` | `devio-contracts/contracts/DevioToken.sol` |
| `DevioFlywheel.sol` | `devio-contracts/contracts/DevioFlywheel.sol` |
| `DevioGovernor.sol` | `devio-contracts/contracts/DevioGovernor.sol` |
| `DevioStaking.sol` | `devio-contracts/contracts/DevioStaking.sol` |
| `HandoffAnchor.sol` | `devio-contracts/contracts/HandoffAnchor.sol` |
| `devio/*.sol` (11 contracts) | `devio-contracts/contracts/` |

Stay based, build in `devio-contracts/` 😎
