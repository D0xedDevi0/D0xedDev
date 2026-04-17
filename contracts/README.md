# Solidity Contracts — Reference Copies

> ⚠️ **Source of truth**: [`devio-contracts/contracts/`](../devio-contracts/contracts/)

The canonical Solidity source files live in `devio-contracts/contracts/` alongside
the Hardhat project that compiles and deploys them.

The files in this directory are **reference copies** kept for easy browsing and
GitHub code-search indexing. They may lag behind the Hardhat project. Always
edit and compile from `devio-contracts/contracts/`.

## Contracts

| Contract | Purpose |
|----------|---------|
| `DEVIO.sol` | ERC-20 $DEVIO token |
| `DevioFlywheel.sol` | Aerodrome swap-and-burn deflationary flywheel |
| `DevioGovernor.sol` | On-chain DAO governance (Governor + Timelock) |
| `DevioStaking.sol` | $DEVIO staking with reward distribution |
| `EthSkillsBadge.sol` | Developer achievement NFT badges |
| `HandoffAnchor.sol` | Multi-agent handoff chain anchoring |

See [`devio-contracts/`](../devio-contracts/) for compilation, testing, and
deployment tooling.
