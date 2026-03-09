# deployments/

This directory stores deployment manifests for all D0xedDev smart contract deployments.

## Purpose

Each deployment (mainnet or testnet) produces a JSON manifest file capturing:
- The network and chain ID
- All deployed contract addresses
- Constructor arguments
- Verification status
- Deployment timestamp

These manifests serve as the source of truth for contract addresses and are consumed
by `scripts/verify-contracts.sh` for post-deploy Basescan verification.

## Manifest Format

```json
{
  "network": "base",
  "chainId": "8453",
  "deployedAt": "2025-01-01T00:00:00.000Z",
  "deployer": "0xYourDeployerAddress",
  "contracts": {
    "DEVIO": {
      "address": "0x...",
      "constructorArgs": ["0xOwner"],
      "verified": true
    },
    "DevioGovernor": {
      "address": "0x...",
      "constructorArgs": ["0xDevioToken", "0xTimelock"],
      "verified": true
    },
    "DevioTimelock": {
      "address": "0x...",
      "constructorArgs": [172800, [], [], "0xDeployer"],
      "verified": true
    },
    "DevioStaking": {
      "address": "0x...",
      "constructorArgs": ["0xDevioToken"],
      "verified": true
    },
    "UniswapV3Pool": {
      "address": "0x...",
      "pair": "DEVIO/USDC"
    }
  }
}
```

## File Naming Convention

| Pattern | Source |
|---|---|
| `mainnet-YYYYMMDD.json` | `scripts/deploy-mainnet.sh` (per-day manifest) |
| `all-base-YYYY-MM-DDTHH-MM-SS.json` | `devio-contracts/scripts/deploy-all.js` (timestamped) |
| `all-base-sepolia-*.json` | Testnet deploys from `deploy-all.js` |

## Usage with verify-contracts.sh

```bash
# Verify all contracts in a manifest
./scripts/verify-contracts.sh deployments/mainnet-20250101.json

# Or using the npm script
npm run contracts:verify -- deployments/mainnet-20250101.json
```

## Important Notes

- **Do NOT commit** real contract addresses until they are publicly announced.
- The `.gitkeep` file exists only to keep the directory tracked by git.
- All `*.json` manifest files are listed in `.gitignore` to prevent accidental secret exposure.
  Remove the gitignore entry once you are ready to commit addresses publicly.
- Template files at `devio-contracts/deployments/base-mainnet.json` and
  `devio-contracts/deployments/base-sepolia.json` contain placeholder addresses only.
