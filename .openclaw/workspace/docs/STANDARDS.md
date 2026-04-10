# 📜 D0XEDDEV Ethereum Standards Reference

> **Sources:** [ethskills.com/standards](https://ethskills.com/standards) · [ethereum.org Token Standards](https://ethereum.org/en/developers/docs/standards/tokens/)
>
> Complete reference of all ERC/EIP standards implemented in the D0XEDDEV codebase,
> with contract mappings and rationale for each choice.

---

## Standards Used in D0XEDDEV

### ERC-20 — Fungible Token Standard
**EIP:** [EIP-20](https://eips.ethereum.org/EIPS/eip-20)
**ethereum.org:** https://ethereum.org/en/developers/docs/standards/tokens/erc-20/
**ethskills.com:** https://ethskills.com/standards

**What it does:** Defines the interface for fungible tokens — `transfer`, `approve`, `allowance`, `balanceOf`, `totalSupply`, `transferFrom`.

**Used in:**
- `DEVIO.sol` — primary implementation (1B fixed supply, no mint)
- `DevioToken.sol` — alternative/legacy token implementation
- `MockERC20.sol` — test mock with `mint` function
- `MockERC20Votes.sol` — test mock with voting capabilities

**Why chosen:** ERC-20 is the universal fungible token standard on Ethereum. Every DEX, wallet, and DeFi protocol supports it.

---

### ERC20Votes — On-Chain Vote-Weight Checkpoints
**EIP:** [EIP-5805](https://eips.ethereum.org/EIPS/eip-5805)
**OpenZeppelin:** [ERC20Votes](https://docs.openzeppelin.com/contracts/5.x/api/token/erc20#ERC20Votes)

**What it does:** Extends ERC-20 with vote-weight checkpoints that snapshot token balances at each block. Prevents flash-loan governance attacks by using historical balances for voting.

**Used in:**
- `DEVIO.sol` — enables on-chain governance voting power
- `MockERC20Votes.sol` — test mock

**Why chosen:** Required for `DevioGovernor.sol` (OpenZeppelin Governor) to track voting power. Prevents flash-loan governance attacks by using past-block snapshots.

---

### ERC20Permit — Gasless Token Approvals (EIP-2612)
**EIP:** [EIP-2612](https://eips.ethereum.org/EIPS/eip-2612)
**EIP:** [EIP-712](https://eips.ethereum.org/EIPS/eip-712) (underlying typed data signing)

**What it does:** Allows users to approve token spending via an off-chain EIP-712 signature instead of an on-chain `approve` transaction. The permit signature can be attached to the target transaction, enabling gasless approvals.

**Used in:**
- `DEVIO.sol` — `permit(owner, spender, value, deadline, v, r, s)` function
- `MockERC20Votes.sol` — test mock

**Why chosen:** Reduces UX friction — users don't need to pay gas for a separate `approve` tx. Particularly valuable on L2 where gas is cheap but not free.

---

### ERC20Burnable — Token Burning
**OpenZeppelin:** [ERC20Burnable](https://docs.openzeppelin.com/contracts/5.x/api/token/erc20#ERC20Burnable)

**What it does:** Adds `burn(amount)` and `burnFrom(account, amount)` functions that permanently destroy tokens, reducing total supply.

**Used in:**
- `DEVIO.sol` — users can burn their own DEVIO; DevioFlywheel burns via `burnFrom`

**Why chosen:** Enables the deflationary tokenomics flywheel — x402 revenue is swapped to DEVIO and burned, reducing supply over time.

---

### ERC-4626 — Tokenized Vault Standard
**EIP:** [EIP-4626](https://eips.ethereum.org/EIPS/eip-4626)
**ethereum.org:** https://ethereum.org/en/developers/docs/standards/tokens/erc-4626/
**ethskills.com:** https://ethskills.com/money-legos

**What it does:** Standardizes the interface for tokenized yield-bearing vaults. Depositors receive "share" tokens that appreciate in value as the vault accrues yield. Key functions: `deposit`, `mint`, `withdraw`, `redeem`, `totalAssets`, `convertToShares`, `convertToAssets`, `previewDeposit`, `previewWithdraw`.

**Used in:**
- `DevioVault.sol` — dDEVIO shares for auto-compounding DEVIO staking

**Why chosen:** ERC-4626 is the DeFi standard for yield vaults. Any vault-aware protocol (aggregators, dashboards) can integrate without custom adapters. The share-price mechanism naturally compounds rewards for all depositors without per-user tracking.

---

### ERC-721 — Non-Fungible Token Standard
**EIP:** [EIP-721](https://eips.ethereum.org/EIPS/eip-721)
**ethereum.org:** https://ethereum.org/en/developers/docs/standards/tokens/erc-721/

**What it does:** Defines the interface for unique, non-fungible tokens (NFTs). Each token has a unique `tokenId` and an owner.

**Used in:**
- `DevioBadge.sol` — agent achievement NFTs (milestone badges for the registry)

**Why chosen:** Agent badges are non-fungible — each represents a unique achievement for a specific agent. NFTs also integrate natively with marketplaces and wallets.

---

### EIP-712 — Typed Structured Data Signing
**EIP:** [EIP-712](https://eips.ethereum.org/EIPS/eip-712)

**What it does:** Defines a standard for hashing and signing structured data off-chain, with human-readable display in wallets. Used as the foundation for EIP-2612 (Permit) and multi-sig signature schemes.

**Used in:**
- `DEVIO.sol` — underlying permit signature hashing (via ERC20Permit)
- `DevioMultisigVault.sol` — multi-sig transaction signing
- `devio-x402-server` — agent registration signature verification

**Why chosen:** Prevents signature replay attacks (domain separator includes contract address + chainId) and enables human-readable signing prompts in MetaMask.

---

### OpenZeppelin Governor — On-Chain DAO Governance
**Standard:** [EIP-5805](https://eips.ethereum.org/EIPS/eip-5805), [EIP-6372](https://eips.ethereum.org/EIPS/eip-6372)
**OpenZeppelin:** [Governor](https://docs.openzeppelin.com/contracts/5.x/governance)
**ethereum.org:** https://ethereum.org/en/dao/

**What it does:** Full DAO governance framework — proposal creation, voting, timelock queue, execution. Proposals require quorum and voting period; execution is delayed by timelock.

**Used in:**
- `DevioGovernor.sol` — D0XEDDEV DAO governance
- `DevioTimelock.sol` — execution delay for passed proposals (2-day default)

**Why chosen:** OpenZeppelin Governor is the battle-tested standard for on-chain DAO governance. Integrates with ERC20Votes for flash-loan-resistant voting.

---

### ERC-1967 — Proxy Storage Slots (Reference)
**EIP:** [EIP-1967](https://eips.ethereum.org/EIPS/eip-1967)

**What it does:** Standardizes storage slots for proxy contract metadata (implementation address, admin, beacon). Prevents storage collisions between proxy and implementation.

**Current status in D0XEDDEV:**
- ⚠️ Not currently used — all D0XEDDEV contracts are direct (non-upgradeable) implementations.
- If upgradeable proxies are introduced in future phases, ERC-1967 (UUPS or Transparent pattern) should be used.

---

## Standards Roadmap

| Standard | Status | Planned For |
|---|---|---|
| ERC-20 | ✅ Live | DEVIO.sol |
| ERC20Votes | ✅ Live | DEVIO.sol |
| ERC20Permit (EIP-2612) | ✅ Live | DEVIO.sol |
| ERC20Burnable | ✅ Live | DEVIO.sol |
| ERC-4626 | ✅ Live | DevioVault.sol |
| ERC-721 | ✅ Live | DevioBadge.sol |
| EIP-712 | ✅ Live | Permit + MultiSig |
| OZ Governor | ✅ Live | DevioGovernor.sol |
| ERC-4337 (AA) | 🗺️ Roadmap | Phase 22 — Gasless Agent Ops |
| ERC-1967 (Proxy) | 🗺️ Roadmap | If upgrades needed |
| ERC-8004 (Agent Identity) | 🗺️ Roadmap | Phase 23 — On-chain Agent Registry |

---

## 📚 References

- [ethskills.com/standards](https://ethskills.com/standards) — AI-agent-native standards curriculum
- [ethereum.org Token Standards](https://ethereum.org/en/developers/docs/standards/tokens/)
- [OpenZeppelin Contracts 5.x Docs](https://docs.openzeppelin.com/contracts/5.x/)
- [EIPs Repository](https://eips.ethereum.org/)
- [D0XEDDEV Contracts](devio-contracts/contracts/)
