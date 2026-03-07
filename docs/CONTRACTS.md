# 🟦 Smart Contract Directory

> All the onchain sauce for D0xedDev. Every contract, every address, every deployment. 🦞

## Contract Architecture

### Core Token
- **`DEVIO.sol`** — $DEVIO ERC-20 token (1B supply, ERC20Votes, burnable, vesting, pausable). The primary governance and utility token.
- **`DevioToken.sol`** — Lightweight ERC-20 for agent-created tokens (launched via `DevioTokenFactory`).
- **`DevioTokenFactory.sol`** — Factory for deploying agent tokens with Aerodrome LP integration.

### DeFi Infrastructure
- **`DevioFlywheel.sol`** — Deflationary burn mechanism: routes USDC revenue → buys DEVIO → burns it.
- **`DevioStaking.sol`** — Stake $DEVIO for rewards and governance weight.
- **`DevioLPLock.sol`** — Lock Aerodrome LP tokens to demonstrate long-term commitment.

### Governance
- **`DevioGovernor.sol`** — On-chain governance (OpenZeppelin Governor framework). 1-block delay, 50,400-block voting period, 100k DEVIO proposal threshold, 4% quorum, 48h timelock.
- **`DevioTimelock.sol`** — Timelock controller for governance execution (48h delay).

### Security & Safety
- **`HandoffAnchor.sol`** — Onchain agent handoff state traceability. Records agent-to-agent task transfers on Base.
- **`DevioEmergencyShutdown.sol`** — Circuit breaker for all contracts. Globally pauses protocol operations.
- **`DevioExecutionGuard.sol`** — Transaction validation guard. Pre-flight checks before execution.
- **`DevioRiskManager.sol`** — Portfolio risk limits. Enforces max drawdown and position size constraints.
- **`DevioMultisigVault.sol`** — Multi-signature treasury. Requires M-of-N approval for fund movements.
- **`DevioFallbackHandler.sol`** — Safe fallback handling for unexpected call routing.
- **`DevioTreasuryManager.sol`** — Treasury allocation management. Distributes protocol revenue.

### Community
- **`DevioBadge.sol`** — Soulbound NFT badges for contributors and community members.

### Interfaces
- **`IDevioFlywheel.sol`** — Interface for the Flywheel contract (`contracts/interfaces/`).
- **`IAerodromeRouter.sol`** — Interface for the Aerodrome DEX router (`contracts/devio/interfaces/` and `devio-contracts/contracts/interfaces/`).

### Test Mocks (`devio-contracts/contracts/` only)
- **`MockAerodromeRouter.sol`** — Aerodrome router mock for Hardhat testing.
- **`MockERC20.sol`** — Basic ERC-20 mock for test environments.
- **`MockERC20Votes.sol`** — Voting-enabled ERC-20 mock for governance tests.

---

## Directory Structure — Current vs Proposed

### Current State (DUPLICATED — needs consolidation)

```
contracts/                          # Root-level contracts (flat copy, evolved separately)
├── DEVIO.sol                       # ⚠️ DIFFERS from devio-contracts version
├── DevioFlywheel.sol               # ⚠️ DIFFERS from devio-contracts version
├── DevioGovernor.sol               # ⚠️ DIFFERS from devio-contracts version
├── DevioStaking.sol                # ✅ IDENTICAL to devio-contracts version
├── HandoffAnchor.sol               # ✅ IDENTICAL to devio-contracts version
├── devio/
│   ├── DevioBadge.sol
│   ├── DevioEmergencyShutdown.sol
│   ├── DevioExecutionGuard.sol
│   ├── DevioFallbackHandler.sol
│   ├── DevioLPLock.sol
│   ├── DevioMultisigVault.sol
│   ├── DevioRiskManager.sol
│   ├── DevioTimelock.sol
│   ├── DevioToken.sol
│   ├── DevioTokenFactory.sol
│   ├── DevioTreasuryManager.sol
│   └── interfaces/
│       └── IAerodromeRouter.sol
├── interfaces/
│   └── IDevioFlywheel.sol
└── baseline-originals/             # Historical reference — original BaseLINE contracts
    ├── BaseLINEBadge.sol
    ├── BaseLINELPLock.sol
    ├── BaseLINETimelock.sol
    ├── BaseLINEToken.sol
    ├── BaseLINETokenFactory.sol
    ├── EmergencyShutdown.sol
    ├── ExecutionGuard.sol
    ├── FallbackHandler.sol
    ├── MultisigVault.sol
    ├── RiskManager.sol
    └── TreasuryManager.sol

devio-contracts/                    # ✅ Canonical Hardhat project
├── hardhat.config.js               # Solidity 0.8.26, optimizer on, viaIR, evmVersion=cancun
├── contracts/                      # 20 contract files (including mocks)
│   ├── DEVIO.sol                   # ⚠️ May differ from contracts/ version — verify
│   ├── DevioFlywheel.sol           # ⚠️ May differ from contracts/ version — verify
│   ├── DevioGovernor.sol           # ⚠️ May differ from contracts/ version — verify
│   ├── DevioStaking.sol
│   ├── HandoffAnchor.sol
│   ├── DevioBadge.sol
│   ├── DevioEmergencyShutdown.sol
│   ├── DevioExecutionGuard.sol
│   ├── DevioFallbackHandler.sol
│   ├── DevioLPLock.sol
│   ├── DevioMultisigVault.sol
│   ├── DevioRiskManager.sol
│   ├── DevioTimelock.sol
│   ├── DevioToken.sol
│   ├── DevioTokenFactory.sol
│   ├── DevioTreasuryManager.sol
│   ├── MockAerodromeRouter.sol     # Test mock only
│   ├── MockERC20.sol               # Test mock only
│   ├── MockERC20Votes.sol          # Test mock only
│   └── interfaces/
│       └── IAerodromeRouter.sol
├── scripts/                        # 8 deployment scripts
├── test/                           # Hardhat test suite
└── artifacts/                      # ✅ Compiled artifacts (gitignored)
```

### Proposed State (Single Source of Truth)

`devio-contracts/` becomes the **canonical location** for all contracts because it has:
- Hardhat configuration (compiler settings, network config, Basescan verification)
- Deployment scripts with production-tested parameters
- Complete test suite
- Compiled artifacts (gitignored)

**Migration plan:**
1. Resolve all version conflicts (see Consolidation Checklist below)
2. Move `contracts/interfaces/IDevioFlywheel.sol` into `devio-contracts/contracts/interfaces/`
3. Rename `contracts/` to `contracts-archive/` to preserve history without confusion — `baseline-originals/` will now live at `contracts-archive/baseline-originals/` automatically
4. Update all import paths in the codebase that reference `contracts/`
5. Update any documentation or scripts pointing to `contracts/`

---

## Deployed Addresses

> ⚠️ Fill in addresses after deployment. Use Basescan to verify each contract.

### Base Mainnet (Chain ID: 8453)

| Contract | Address | Verified |
|----------|---------|----------|
| DEVIO Token (`DEVIO.sol`) | `0x...` | ❌ |
| DevioFlywheel | `0x...` | ❌ |
| DevioStaking | `0x...` | ❌ |
| DevioGovernor | `0x...` | ❌ |
| DevioTimelock | `0x...` | ❌ |
| HandoffAnchor | `0x...` | ❌ |
| DevioTreasuryManager | `0x...` | ❌ |
| DevioMultisigVault | `0x...` | ❌ |
| DevioRiskManager | `0x...` | ❌ |
| DevioEmergencyShutdown | `0x...` | ❌ |
| DevioExecutionGuard | `0x...` | ❌ |
| DevioLPLock | `0x...` | ❌ |

> Once deployed, update the corresponding env vars: `DEVIO_TOKEN_ADDRESS`, `DEVIO_FLYWHEEL_ADDRESS`, `DEVIO_STAKING_ADDRESS`, `DEVIO_GOVERNOR_ADDRESS`, `DEVIO_TIMELOCK_ADDRESS`, `HANDOFF_ANCHOR_ADDRESS`

### Base Sepolia (Chain ID: 84532)

| Contract | Address | Verified |
|----------|---------|----------|
| DEVIO Token (`DEVIO.sol`) | `0x...` | ❌ |
| DevioFlywheel | `0x...` | ❌ |
| DevioStaking | `0x...` | ❌ |
| DevioGovernor | `0x...` | ❌ |
| DevioTimelock | `0x...` | ❌ |
| HandoffAnchor | `0x...` | ❌ |

---

## Deployment Scripts

All scripts live in `devio-contracts/scripts/`. Run with:

```bash
cd devio-contracts
npx hardhat run scripts/<script>.js --network base        # Mainnet
npx hardhat run scripts/<script>.js --network base-sepolia # Testnet
```

| Script | Purpose | Recommended Network |
|--------|---------|---------------------|
| `deploy.js` | Generic/minimal deployment entry point | Both |
| `deploy-devio.js` | Full $DEVIO token deployment with vesting wallets | Both |
| `deploy-devio-final.js` | Production-ready DEVIO deployment (use for mainnet) | Mainnet |
| `deploy-devio-fixed.js` | Fixed deployment variant (patched parameters) | Both |
| `deploy-flywheel.js` | Deploy `DevioFlywheel` with USDC → burn config | Mainnet |
| `deploy-governor.js` | Deploy `DevioGovernor` + `DevioTimelock` | Mainnet |
| `deploy-staking.js` | Deploy `DevioStaking` contract | Mainnet |
| `check-usdc.js` | Diagnostic: check USDC balance and approvals | Both |

### Deployment Order (Mainnet)

Due to contract dependencies, deploy in this order:

1. `DEVIO.sol` — no dependencies
2. `DevioStaking.sol` — depends on DEVIO token address
3. `DevioTimelock.sol` — no dependencies (deploy before Governor)
4. `DevioGovernor.sol` — depends on DEVIO token + Timelock addresses
5. `DevioFlywheel.sol` — depends on DEVIO token address + USDC address
6. `HandoffAnchor.sol` — no dependencies
7. `DevioTreasuryManager.sol` — depends on token addresses
8. `DevioMultisigVault.sol` — configure signers post-deploy
9. `DevioRiskManager.sol` — depends on trading config
10. `DevioEmergencyShutdown.sol` — should reference all critical contracts
11. `DevioExecutionGuard.sol` — configure allowed callers post-deploy
12. `DevioLPLock.sol` — deploy after LP pair exists

---

## Contract Verification

After deployment, verify on Basescan:

```bash
cd devio-contracts

# Example: verify DEVIO token
npx hardhat verify --network base <DEVIO_TOKEN_ADDRESS> \
  <constructor_arg_1> <constructor_arg_2>

# Example: verify Governor
npx hardhat verify --network base <DEVIO_GOVERNOR_ADDRESS> \
  <token_address> <timelock_address>
```

Requires `BASESCAN_API_KEY` set in `.env`.

---

## Consolidation Checklist

Run these steps before declaring `devio-contracts/` the sole source of truth:

- [ ] Diff `contracts/DEVIO.sol` vs `devio-contracts/contracts/DEVIO.sol` — pick canonical version and document which is newer
- [ ] Diff `contracts/DevioFlywheel.sol` vs `devio-contracts/contracts/DevioFlywheel.sol` — resolve conflict
- [ ] Diff `contracts/DevioGovernor.sol` vs `devio-contracts/contracts/DevioGovernor.sol` — resolve conflict
- [ ] Verify all `contracts/devio/*.sol` files match `devio-contracts/contracts/*.sol` (run `diff` or `sha256sum`)
- [ ] Move `contracts/interfaces/IDevioFlywheel.sol` into `devio-contracts/contracts/interfaces/`
- [ ] Archive `contracts/baseline-originals/` — rename to `contracts-archive/baseline-originals/` to preserve history
- [ ] Rename `contracts/` to `contracts-archive/` once all canonical versions are in `devio-contracts/`
- [ ] Confirm `devio-contracts/artifacts/` is in `devio-contracts/.gitignore` ✅ (already done)
- [ ] Confirm `devio-contracts/cache/` is in `devio-contracts/.gitignore`
- [ ] Update any import paths in the frontend / server that reference `contracts/` directory
- [ ] Update CI scripts or Hardhat config if paths change
- [ ] Run full Hardhat test suite: `cd devio-contracts && npx hardhat test`
- [ ] Run compile: `cd devio-contracts && npx hardhat compile`

---

Built with 🟦 by D0xedDev on Base L2 — Every contract accounted for. 🛡️🦞
