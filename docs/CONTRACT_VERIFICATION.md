# Contract Verification on Basescan

This document explains how to verify Devio smart contracts on [Basescan](https://basescan.org),
the block explorer for Base L2 (and its Sepolia testnet).

Verified source code builds community trust and enables users to directly read and interact
with contracts through the Basescan UI.

---

## Prerequisites

| Requirement | Details |
|-------------|---------|
| `BASESCAN_API_KEY` | Free API key from [basescan.org/myapikey](https://basescan.org/myapikey) |
| `ALCHEMY_API_KEY` | Alchemy RPC key for Base mainnet / Sepolia |
| `DEVIO_WALLET_KEY` | Deployer private key (only needed during deployment, not verification) |
| Node.js 20+ | For running Hardhat |

Add all required env vars to `.env` in the repo root before running any commands.

---

## Deployed Addresses

Deployed contract addresses are stored in:

| File | Network |
|------|---------|
| `devio-contracts/deployments/base-mainnet.json` | Base mainnet (chain 8453) |
| `devio-contracts/deployments/base-sepolia.json` | Base Sepolia testnet (chain 84532) |

Both files ship as **placeholder templates** with `0x000...000` addresses. After deployment,
update the `address` fields with the real on-chain addresses and set `"verified": true` as
each contract is confirmed on Basescan.

> **Important:** Do not commit real private keys or secrets. The address files themselves
> are safe to commit once addresses are populated.

---

## How to Verify Contracts Manually

### Verify a Single Contract

```bash
cd devio-contracts

# Base mainnet
npx hardhat verify --network base <CONTRACT_ADDRESS> <CONSTRUCTOR_ARG_1> <CONSTRUCTOR_ARG_2>

# Base Sepolia testnet
npx hardhat verify --network base-sepolia <CONTRACT_ADDRESS> <CONSTRUCTOR_ARG_1>
```

**Examples:**

```bash
# DEVIO token (constructor: initialOwner address)
npx hardhat verify --network base 0xYourDevioAddress 0xYourDeployerAddress

# DevioGovernor (constructor: token address, timelock address)
npx hardhat verify --network base 0xYourGovernorAddress 0xYourDevioAddress 0xYourTimelockAddress

# DevioTimelock (constructor: minDelay, proposers[], executors[], admin)
npx hardhat verify --network base 0xYourTimelockAddress 172800 '[]' '[]' 0xYourAdminAddress

# DevioStaking (constructor: devio token address)
npx hardhat verify --network base 0xYourStakingAddress 0xYourDevioAddress
```

### Verify All Configured Contracts at Once

Use the bulk verification script, which reads addresses from the deployment JSON file:

```bash
cd devio-contracts

# Base mainnet
npx hardhat run scripts/verify-contracts.js --network base

# Base Sepolia
npx hardhat run scripts/verify-contracts.js --network base-sepolia
```

The script will:
1. Load addresses from `deployments/base-mainnet.json` (or `base-sepolia.json`)
2. Skip contracts with placeholder / zero addresses
3. Verify each contract in sequence
4. Print a pass/fail summary at the end

Individual address overrides can be passed via environment variables:

```bash
DEVIO_TOKEN_ADDRESS=0xAbc... \
DEVIO_GOVERNOR_ADDRESS=0xDef... \
npx hardhat run scripts/verify-contracts.js --network base
```

---

## How to Trigger the CI Verification Workflow

The GitHub Actions workflow `.github/workflows/verify-contracts.yml` can be triggered:

### Manually (workflow_dispatch)

1. Navigate to **Actions** → **Verify Contracts on Basescan**
2. Click **Run workflow**
3. Select the target network (`base` or `base-sepolia`)
4. Optionally enter individual contract addresses to override the deployment file
5. Click **Run workflow**

### Automatically on push to `main`

The workflow also fires automatically when any of the following change on `main`:
- `devio-contracts/contracts/**` (contract source files)
- `devio-contracts/scripts/deploy-*.js` (deploy scripts)
- `devio-contracts/deployments/**` (deployment address files)

This allows post-deploy verification to happen automatically if you commit an updated
deployment JSON after a successful deploy.

---

## Required GitHub Secrets

Configure these in **Settings → Secrets and variables → Actions**:

| Secret | Description |
|--------|-------------|
| `BASESCAN_API_KEY` | Basescan API key (required) |
| `BASE_RPC_URL` | Base mainnet RPC URL (optional — Alchemy URL is used by default) |
| `ALCHEMY_API_KEY` | Alchemy API key used to build the RPC URL |

---

## Hardhat Configuration

The `@nomicfoundation/hardhat-verify` plugin is already installed and configured in
`devio-contracts/hardhat.config.js` with the following settings:

```js
etherscan: {
  apiKey: {
    base: process.env.BASESCAN_API_KEY,
    'base-sepolia': process.env.BASESCAN_API_KEY,
  },
  customChains: [
    {
      network: 'base',
      chainId: 8453,
      urls: {
        apiURL: 'https://api.basescan.org/api',
        browserURL: 'https://basescan.org',
      },
    },
    {
      network: 'base-sepolia',
      chainId: 84532,
      urls: {
        apiURL: 'https://api-sepolia.basescan.org/api',
        browserURL: 'https://sepolia.basescan.org',
      },
    },
  ],
},
```

---

## How to Add a New Contract to the Verification Pipeline

1. **Add the contract address** to `devio-contracts/deployments/base-mainnet.json`
   (and `base-sepolia.json` if applicable), including the correct `constructorArgs`.

2. **Add an entry** to `devio-contracts/scripts/verify-contracts.js` in the `contracts` array:
   ```js
   {
     name: 'MyNewContract',
     address: addresses.MyNewContract,
     constructorArgs: c.MyNewContract?.constructorArgs
       ? resolveConstructorArgs(c.MyNewContract.constructorArgs, placeholderMap)
       : [],
   },
   ```

3. **Add an address resolution entry** near the top of `verify-contracts.js`:
   ```js
   MyNewContract: resolveAddress('MY_NEW_CONTRACT_ADDRESS', c.MyNewContract),
   ```

4. Optionally add a `workflow_dispatch` input to the CI workflow if you want to be
   able to pass the address via the GitHub UI.

---

## Troubleshooting

| Error | Solution |
|-------|---------|
| `BASESCAN_API_KEY is not set` | Set `BASESCAN_API_KEY` in `.env` or GitHub secrets |
| `Already Verified` | Safe to ignore — the script treats this as success |
| `Contract source code already verified` | Same as above |
| `Fail - Unable to verify` | Check that constructor args match the deployed bytecode exactly |
| Rate limit errors | Add delays between requests; the script already waits 2 s between contracts |
| `bytecode doesn't match` | Ensure the local compiler version matches what was used during deployment (pinned to 0.8.26 with `viaIR=true`, `evmVersion=cancun`) |
