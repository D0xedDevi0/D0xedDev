# Chain Anchoring Guide

Anchoring the handoff chain to Base L2 creates an immutable, publicly-verifiable audit trail of every multi-agent task handoff stored in Postgres.

## Architecture

```
Postgres handoff_chain (append-only)
    ↓ (every 4 hours via cron)
Merkle Tree Hash
    ↓
HandoffAnchor.sol: anchorChain(bytes32 hash, uint256 taskCount, string ipfsHash)
    ↓ (tx on Base Mainnet)
Basescan: 0x123...abc (immutable calldata)
    ↓ (verification)
External auditor can query & verify
```

## Setup

### 1. Deploy the Contract

```bash
npx hardhat run scripts/deploy-anchor.js --network base
```

Copy the deployed address and add it to your `.env`:

```env
HANDOFF_ANCHOR_ADDRESS=0xYourDeployedContractAddress
WALLET_PRIVATE_KEY=your-hot-wallet-private-key
BASE_RPC_URL=https://base-mainnet.g.alchemy.com/v2/YOUR_ALCHEMY_KEY
```

### 2. Run the Migration

```bash
cd devio-x402-server
npx prisma migrate deploy
```

This adds `chain_anchor_tx`, `chain_anchor_hash`, and `chain_anchor_block` fields to the `tasks` table.

### 3. Configure the Cron Job

Add the following line to your server's crontab (`crontab -e`):

```
0 */4 * * * cd /var/www/d0xeddev && npx tsx scripts/anchor-handoff-chain.ts batch 10 >> /var/log/pm2/anchor-out.log 2>> /var/log/pm2/anchor-error.log
```

This anchors up to 10 completed, un-anchored tasks every 4 hours.

## Manual Usage

### Anchor a single task

```bash
npx tsx scripts/anchor-handoff-chain.ts anchor <taskId>
```

### Anchor a batch of completed tasks

```bash
npx tsx scripts/anchor-handoff-chain.ts batch 5
```

## Verification

### View on Basescan

```
https://basescan.org/tx/<tx_hash>
https://basescan.org/address/<HANDOFF_ANCHOR_ADDRESS>
```

### Query the contract directly

```bash
# Total number of anchors
cast call $HANDOFF_ANCHOR_ADDRESS "anchorCount()" --rpc-url $BASE_RPC_URL

# Latest anchor
cast call $HANDOFF_ANCHOR_ADDRESS "getLatestAnchor()" --rpc-url $BASE_RPC_URL

# Verify a specific hash
cast call $HANDOFF_ANCHOR_ADDRESS "verifyHash(bytes32)" <chainHash> --rpc-url $BASE_RPC_URL
```

### Verify anchor from the database

Each anchored task in Postgres contains:

| Field | Description |
|-------|-------------|
| `chain_anchor_tx` | Transaction hash on Base |
| `chain_anchor_hash` | Merkle root of the handoff chain |
| `chain_anchor_block` | Block number of the anchor tx |

Cross-reference `chain_anchor_hash` against the on-chain `anchors` array to prove the handoff chain has not been tampered with.

## How the Merkle Root Is Computed

Each handoff entry in `handoff_chain` is hashed using:

```solidity
keccak256(abi.encodePacked(id, type, agent_id, timestamp, message))
```

The resulting leaf hashes are reduced pairwise (left, right) using `keccak256(abi.encodePacked(left, right))` until a single root remains. This root is stored on-chain via `anchorChain()`.

## Contract Source

See [`contracts/HandoffAnchor.sol`](../contracts/HandoffAnchor.sol).
