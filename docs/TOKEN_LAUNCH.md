# 🚀 $DEVIO Token Mainnet Launch Guide

This document is the step-by-step playbook for launching the `$DEVIO` token and governance system on **Base Mainnet**.

---

## Pre-requisites Checklist

Before running any deployment scripts, confirm every item below:

### Environment Variables
Add these to your `.env` file (see `.env.example`):

```bash
# Required for all deployments
DEVIO_WALLET_KEY=0x...            # Hot wallet private key (used by Hardhat config)
                                   # Also accepted: DEPLOYER_PRIVATE_KEY (aliased automatically)
ALCHEMY_API_KEY=...               # Base Mainnet RPC
BASESCAN_API_KEY=...              # Basescan contract verification

# Set after Phase 2 (token deploy)
DEVIO_TOKEN_ADDRESS=0x...

# Set after Phase 4 (governance deploy)
DEVIO_GOVERNOR_ADDRESS=0x...
DEVIO_TIMELOCK_ADDRESS=0x...

# Set after Phase 5 (staking deploy)
DEVIO_STAKING_ADDRESS=0x...
```

### ETH Balance
- Your deployer wallet needs **≥ 0.1 ETH** on Base Mainnet for gas
- Check balance: `cast balance <YOUR_WALLET> --rpc-url https://mainnet.base.org`

### API Keys
- **Alchemy**: Create a Base Mainnet app at [dashboard.alchemy.com](https://dashboard.alchemy.com)
- **Basescan**: Get an API key at [basescan.org/myapikey](https://basescan.org/myapikey)

### Contracts Compiled
```bash
npm run contracts:compile
```

### Testnet Dry Run (Recommended)
```bash
# Deploy to Base Sepolia first
cd devio-contracts
npx hardhat run scripts/deploy-all.js --network base-sepolia
```

---

## Option A: One-Command Launch (Recommended)

The `deploy-mainnet.sh` orchestrator walks you through every phase with interactive confirmations:

```bash
chmod +x scripts/deploy-mainnet.sh
./scripts/deploy-mainnet.sh
```

This script handles:
- Pre-flight checks (env validation, balance check, chain ID confirm)
- Deploy $DEVIO Token → Governor → Timelock → Staking → Uniswap V3 Pool
- Basescan verification at each step
- Saves deployment manifest to `deployments/mainnet-YYYYMMDD.json`
- Writes `.env.deployed` with all new contract addresses

---

## Option B: Deploy All Contracts (Hardhat Script)

```bash
cd devio-contracts
npx hardhat run scripts/deploy-all.js --network base
```

This deploys Token → Governor + Timelock → Staking in sequence and saves a manifest.

To skip already-deployed contracts, set env vars before running:
```bash
DEVIO_TOKEN_ADDRESS=0x... npx hardhat run scripts/deploy-all.js --network base
```

---

## Option C: Deploy Individual Contracts

### 1. Deploy $DEVIO Token
```bash
cd devio-contracts
npx hardhat run scripts/deploy-devio-final.js --network base
```

### 2. Deploy Governor + Timelock
```bash
DEVIO_TOKEN_ADDRESS=0x... npx hardhat run scripts/deploy-governor.js --network base
```

### 3. Deploy Staking
```bash
DEVIO_TOKEN_ADDRESS=0x... npx hardhat run scripts/deploy-staking.js --network base
```

### 4. Create Uniswap V3 Pool
```bash
cd devio-contracts
DEVIO_TOKEN_ADDRESS=0x... npx hardhat run ../scripts/deploy-uniswap-pool.js --network base
```

---

## Post-Launch Verification Steps

### 1. Verify Contracts on Basescan

```bash
# Using the verification script with a manifest
./scripts/verify-contracts.sh deployments/mainnet-YYYYMMDD.json

# Or the npm script
npm run contracts:verify -- deployments/mainnet-YYYYMMDD.json
```

### 2. Update .env with Contract Addresses

Copy the addresses from the deployment manifest or `deploy-mainnet.sh` output to your `.env`:

```bash
DEVIO_TOKEN_ADDRESS=0x...
DEVIO_GOVERNOR_ADDRESS=0x...
DEVIO_TIMELOCK_ADDRESS=0x...
DEVIO_STAKING_ADDRESS=0x...
```

Then restart the server:
```bash
pm2 restart devio-x402-server
```

### 3. Activate the Flywheel

Once `DEVIO_TOKEN_ADDRESS` is set, enable live burns:
1. Verify `FLYWHEEL_CONTRACT_ADDRESS` is set in `.env`
2. Verify `FLYWHEEL_WALLET_PRIVATE_KEY` wallet has ETH for gas
3. Set `FLYWHEEL_DRY_RUN=false` in `.env`
4. Restart: `pm2 restart devio-x402-server`

### 4. Verify the Uniswap V3 Pool

1. Check the pool address on [Uniswap Info](https://info.uniswap.org/#/base/)
2. Confirm DEVIO/USDC pair is listed with expected liquidity
3. Test a small swap to confirm pool is functional

### 5. Confirm Governance Setup

After deploying Governor + Timelock:
1. Verify on Basescan that roles are set correctly (PROPOSER, EXECUTOR)
2. Confirm deployer has renounced `DEFAULT_ADMIN_ROLE`
3. Test a governance proposal on Base Sepolia before live governance votes

---

## Contract Addresses

> Fill in after mainnet deployment.

| Contract | Address | Basescan |
|---|---|---|
| DEVIO Token | `TBD` | [View](https://basescan.org) |
| DevioGovernor | `TBD` | [View](https://basescan.org) |
| DevioTimelock | `TBD` | [View](https://basescan.org) |
| DevioStaking | `TBD` | [View](https://basescan.org) |
| DevioFlywheel | `TBD` | [View](https://basescan.org) |
| Uniswap V3 Pool (DEVIO/USDC) | `TBD` | [View](https://basescan.org) |

---

## Emergency Procedures

### Pause the Flywheel
```bash
# Set FLYWHEEL_DRY_RUN=true in .env
pm2 restart devio-x402-server
```
The flywheel will immediately stop sending burn transactions.

### Pause Social Posting
```bash
# Set SOCIAL_DRY_RUN=true in .env
pm2 restart social-scheduler
```

### Roll Back Server Deployment
```bash
./scripts/rollback.sh
```
Reverts the last `git pull` and restarts PM2 processes.

### Governance Emergency (On-Chain)

If a malicious governance proposal passes and is queued in the Timelock:
- The 48-hour delay window allows time to identify and cancel it
- The Timelock's `CANCELLER_ROLE` is held by the Governor contract
- A community vote can be initiated via the Governor to cancel the queued tx

**Note**: Once `DEFAULT_ADMIN_ROLE` is renounced, there is no admin override.
The system is fully decentralized. Plan ahead.

### Contract Upgrade Path

All core contracts are **non-upgradeable** by design. To upgrade:
1. Deploy new contract version
2. Submit a governance proposal to migrate state/funds
3. Community votes (7-day voting period, 48-hour timelock delay)
4. Execute migration

---

## Deployment Logs

All deployment logs are saved to `logs/deploy-mainnet-YYYYMMDD-HHMMSS.log`.

Deployment manifests are saved to `deployments/mainnet-YYYYMMDD.json`.

See `deployments/README.md` for the manifest format specification.
