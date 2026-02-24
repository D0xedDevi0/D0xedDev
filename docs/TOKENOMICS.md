# 💎 $DEVIO Tokenomics

> D0xedDev's native token powering x402 payments, governance, and community incentives on Base L2.

---

## Token Overview

| Property       | Value                             |
|----------------|-----------------------------------|
| **Name**       | D0xedDev's DEVIO Token            |
| **Symbol**     | DEVIO                             |
| **Decimals**   | 18                                |
| **Total Supply** | 1,000,000,000 (1B, fixed)       |
| **Contract**   | `contracts/DEVIO.sol`             |
| **Network**    | Base L2 Mainnet (Chain ID: 8453)  |
| **Standard**   | ERC-20 + Burnable + Votes + Permit |

---

## Supply Allocation

```
Total: 1,000,000,000 $DEVIO
════════════════════════════════════════════════

1. Community Rewards (400M — 40%)
   ├── Agent Earnings Pool:   200M
   │   └── Earned via x402 payments (5% of each transaction)
   ├── Staking Rewards:       150M
   │   └── Locked in rewards contract, distributed over 2 years
   └── Referral Incentives:    50M
       └── Unlock on Phase 10 affiliate program

2. Treasury (300M — 30%)
   ├── Uniswap V3 Liquidity:  100M
   │   └── Paired with 40K USDC (target price range ~$0.0004/token; exact range set at Phase 9.2)
   ├── x402 Revenue Reserve:  100M
   │   └── Accumulates as platform revenue grows
   └── Growth Fund:           100M
       └── Marketing, partnerships, ecosystem development

3. Team (200M — 20%)
   ├── Founders (BasedNUKEM):  100M (4-year vesting, 1-month cliff)
   ├── Core Devs:               60M (4-year vesting, 1-year cliff)
   └── Advisors:                40M (2-year vesting)

4. Seed Investors (100M — 10%)
   └── Early supporters (1-year cliff, 2-year vesting)
```

---

## Token Mechanics

### 🔥 Deflationary (Burnable)
Token holders can permanently burn tokens via `burn(amount)` or `burnFrom(account, amount)`.

Treasury executes buyback-and-burn using x402 platform revenue, creating sustained deflationary pressure.

### 🗳️ Governance (ERC20Votes)
Vote-weight checkpoints are recorded on every transfer via ERC20Votes (OpenZeppelin v5).

Phase 10 introduces the D0xedDev DAO. Snapshot vote weights are determined by token balance at the time a proposal is created.

To activate vote delegation: `devio.delegate(yourAddress)` (or delegate to another).

### ✍️ Gasless Approvals (ERC20Permit)
Supports EIP-2612 `permit()` — approve spending without a separate on-chain transaction (signature-based).

### 🔒 Vesting
Linear vesting with a configurable cliff. Team and investor tokens are locked in the DEVIO contract until they vest.

Month durations use a 30-day approximation (2,592,000 seconds per month), which is the DeFi standard. Over a 4-year schedule the maximum calendar drift is ~4 days.

**Vesting parameters:**

| Recipient      | Amount | Cliff   | Duration |
|----------------|--------|---------|----------|
| Founder        | 100M   | 1 month | 4 years  |
| Core Devs      | 60M    | 1 year  | 4 years  |
| Advisors       | 40M    | None    | 2 years  |
| Seed Investors | 100M   | 1 year  | 2 years  |

Release vested tokens: `devio.releaseVestedTokens(beneficiaryAddress)`

### 🚨 Emergency Pause
Owner can pause all transfers in an emergency (`pause()` / `unpause()`). Ownership will be transferred to the DAO governance contract in Phase 10, removing this centralised control.

---

## Deployment

### Prerequisites
- Node.js 18+
- `.env` configured (see `.env.example`)
- ETH on Base Mainnet for gas

```bash
# From devio-contracts/
npm install
npx hardhat compile

# Deploy to Base Mainnet
npx hardhat run ../scripts/deploy-devio.js --network base

# Verify on Basescan
npx hardhat verify --network base <TOKEN_ADDRESS> <OWNER_ADDRESS>
```

After deployment, set `DEVIO_TOKEN_ADDRESS` in your `.env`.

---

## Roadmap

| Phase | Milestone |
|-------|-----------|
| **9.1** | $DEVIO token deployed on Base Mainnet ← *current* |
| **9.2** | Uniswap V3 liquidity pool creation (100M DEVIO / 40K USDC) |
| **9.3** | x402 revenue buyback-and-burn automation |
| **9.4** | Staking contract (150M rewards, 2-year distribution) |
| **10**  | DAO governance launch — ownership transferred to Governor contract |

---

## Security

- **No mint function**: Supply is immutable after construction.
- **Audited base**: Built on OpenZeppelin Contracts v5 (audited library).
- **Time-locked vesting**: Team / investor tokens cannot be withdrawn early.
- **Renounce-ready**: Owner can transfer control to a DAO Governor (Phase 10).

---

## Links

- Contract source: [`contracts/DEVIO.sol`](../contracts/DEVIO.sol)
- Deployment script: [`scripts/deploy-devio.js`](../scripts/deploy-devio.js)
- Basescan: `https://basescan.org/token/<DEVIO_TOKEN_ADDRESS>` (after deploy)
