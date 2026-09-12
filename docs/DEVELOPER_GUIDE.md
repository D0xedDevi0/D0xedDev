# 📖 D0XEDDEV Developer Guide

> **Sources:** [ethskills.com](https://ethskills.com) · [ethereum.org/developers](https://ethereum.org/en/developers/)
>
> Complete onboarding guide for new contributors to the D0XEDDEV Agent Hub codebase.
> This guide walks through the full architecture with the lens of Ethereum development skills.

---

## 🗺️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                    d0xeddev.com (Vercel)                    │
│              Next.js 16 Frontend + App Router               │
│   /, /agents, /trading, /intel, /token, /eth-skills, ...   │
└──────────────────────┬──────────────────────────────────────┘
                       │ HTTPS (Next.js proxy routes)
┌──────────────────────▼──────────────────────────────────────┐
│                api.d0xeddev.com (VPS / PM2)                 │
│             Express.js 5 + x402 Payment Middleware          │
│                                                             │
│  /api/eth-skills   /api/agents   /api/trading   /api/intel  │
│  /api/contract-registry (0.01 USDC)             /api/tasks  │
└──────────────────────┬──────────────────────────────────────┘
                       │ ethers.js / JSON-RPC
┌──────────────────────▼──────────────────────────────────────┐
│                  Base L2 Mainnet (Chain 8453)               │
│   DEVIO.sol · DevioStaking · DevioFlywheel · DevioVault    │
│   DevioGovernor · DevioMultisigVault · HandoffAnchor        │
└─────────────────────────────────────────────────────────────┘
```

---

## 🚀 Quick Start

### Prerequisites
- Node.js 20+
- Python 3.11+ (for ML server)
- PostgreSQL (for Prisma ORM)
- `.env` file configured from `.env.example`

### 1. Clone and Install
```bash
git clone https://github.com/D0xedDevi0/D0XEDDEV.git
cd D0XEDDEV
npm ci                          # Frontend dependencies
cd devio-x402-server && npm ci  # Backend dependencies
cd ../devio-contracts && npm ci # Contract dependencies
```

### 2. Start the Dev Environment
```bash
# Terminal 1: Frontend
npm run dev                     # http://localhost:3000

# Terminal 2: Backend (requires .env with DB + x402 config)
cd devio-x402-server
node index.js                   # http://localhost:4020

# Terminal 3: ML server (optional)
python -m ml.server             # http://localhost:5000
```

### 3. Run Tests
```bash
# Contract tests (Hardhat)
cd devio-contracts && npx hardhat test

# Frontend lint + typecheck
npm run lint
npx tsc --noEmit

# Backend unit tests (Vitest)
cd devio-x402-server && npm test
```

---

## 🏗️ Understanding the Smart Contract Layer

> **ethskills.com reference:** [Security](https://ethskills.com/security) · [Standards](https://ethskills.com/standards) · [Money Legos](https://ethskills.com/money-legos)

### Contract Directory
All canonical contracts live in `devio-contracts/contracts/`. The root `contracts/` directory
contains copies kept in sync — always edit `devio-contracts/contracts/` for compilation.

### Key Contracts
| Contract | Role | Key Standards |
|---|---|---|
| `DEVIO.sol` | Native ERC-20 token | ERC-20, ERC20Votes, ERC20Permit, ERC20Burnable |
| `DevioStaking.sol` | Visibility boost staking | ReentrancyGuard, Pausable, 7-day cooldown |
| `DevioFlywheel.sol` | Swap-and-burn flywheel | ReentrancyGuard, Aerodrome integration |
| `DevioVault.sol` | Auto-compounding vault | ERC-4626 tokenized vault (dDEVIO shares) |
| `DevioGovernor.sol` | DAO governance | OZ Governor, ERC20Votes |
| `DevioTimelock.sol` | Governance delay | TimelockController |
| `DevioMultisigVault.sol` | Treasury multi-sig | EIP-712 signatures |
| `HandoffAnchor.sol` | Agent task anchoring | Events only (off-chain indexing) |

### Adding a New Contract
1. Create `devio-contracts/contracts/MyContract.sol` (pragma `^0.8.26`)
2. Add a corresponding `devio-contracts/test/MyContract.test.js`
3. Add a deploy script to `devio-contracts/scripts/deploy-mycontract.js`
4. Run `npx hardhat compile` to verify compilation
5. Update `devio-contracts/deployments/base-sepolia.json` with the new entry
6. Sync the file to `contracts/MyContract.sol` for the root reference

---

## 🌐 Web3 Integration

### Frontend ↔ Contract Communication
The frontend doesn't call contracts directly — it goes through the x402 server API or uses
Next.js proxy routes. Direct reads (balances, vote power) use `ethers.js` via Alchemy RPC.

```typescript
// Example: read DEVIO balance
import { ethers } from 'ethers';
const provider = new ethers.JsonRpcProvider(process.env.NEXT_PUBLIC_ALCHEMY_RPC_URL);
const devio = new ethers.Contract(DEVIO_ADDRESS, ERC20_ABI, provider);
const balance = await devio.balanceOf(userAddress);
```

### x402 Payment Flow
Agents and users pay USDC to access gated endpoints:
```
1. Client requests gated endpoint → server returns HTTP 402 + payment instructions
2. Client pays USDC via signed transaction (x402 protocol)
3. Client attaches payment proof to retry request → server verifies + serves data
4. Flywheel hook fires: partial USDC → DEVIO swap → burn (async)
```

### Environment Variables
Copy `.env.example` to `.env` and fill in:
- `NEXT_PUBLIC_X402_SERVER_URL` — API server URL
- `NEXT_PUBLIC_ALCHEMY_RPC_URL` — Alchemy RPC for Base
- `DATABASE_URL` — PostgreSQL connection string
- `X402_PAYMENT_ADDRESS` — Wallet to receive x402 USDC payments

See `.env.example` for the full list.

---

## 🧪 Testing Your Changes

> **ethskills.com reference:** [Testing](https://ethskills.com/testing)
> **ethereum.org reference:** https://ethereum.org/en/developers/docs/smart-contracts/testing/

### Contract Tests (Hardhat + Chai)
Test files live in `devio-contracts/test/*.test.js`. They use ESM imports and ethers v6.

```bash
cd devio-contracts
npx hardhat test                           # Run all tests
npx hardhat test test/DEVIO.test.js        # Run one file
REPORT_GAS=true npx hardhat test          # With gas report
```

**Test helpers** (from `test/helpers/setup.js`):
```javascript
import { expectRevert, getEvents, mineBlocks, increaseTime, AMOUNTS, DURATIONS } from './helpers/setup.js';
```

### Writing a New Contract Test
Follow the AAA pattern (Arrange-Act-Assert):
```javascript
describe('MyContract', function () {
  let contract, owner, addr1;

  beforeEach(async function () {
    [owner, addr1] = await hre.ethers.getSigners();
    const Factory = await hre.ethers.getContractFactory('MyContract');
    contract = await Factory.deploy(owner.address);
    await contract.waitForDeployment();
  });

  it('should do X', async function () {
    // Arrange
    const amount = hre.ethers.parseEther('100');
    // Act
    await contract.connect(owner).doSomething(amount);
    // Assert
    expect(await contract.result()).to.equal(amount);
  });
});
```

### Frontend Tests
```bash
npm run lint         # ESLint (TypeScript + React)
npx tsc --noEmit     # Type-check without building
npm run build        # Production build (catches build errors)
```

### Backend Tests (Vitest)
```bash
cd devio-x402-server
npm test             # Unit tests
npm run test:coverage # With coverage report
```

---

## 📦 Deployment Workflow

> **ethskills.com reference:** [Ship Guide](https://ethskills.com)
> **ethereum.org reference:** https://ethereum.org/en/developers/docs/smart-contracts/deploying/

### 1. Test on Base Sepolia First
```bash
cd devio-contracts
npx hardhat run scripts/deploy.js --network base-sepolia
```

### 2. Verify on Basescan (Testnet)
```bash
npx hardhat verify --network base-sepolia <CONTRACT_ADDRESS> <CONSTRUCTOR_ARGS>
```

### 3. Deploy to Base Mainnet
```bash
npx hardhat run scripts/deploy.js --network base
```

### 4. Update Deployment Records
Update `devio-contracts/deployments/base-mainnet.json` with the new addresses.

### 5. Verify on Basescan (Mainnet)
```bash
npx hardhat verify --network base <CONTRACT_ADDRESS> <CONSTRUCTOR_ARGS>
```

Detailed deployment guide: [docs/DEPLOY.md](DEPLOY.md)

---

## 🔒 Security Considerations Before Submitting a PR

> **ethskills.com reference:** [Security](https://ethskills.com/security)

Before opening a PR with contract changes:

1. **Run the security scanner:**
   ```bash
   bash scripts/security-check.sh
   ```

2. **Review the security checklist:**
   - [docs/SecurityChecklist.md](SecurityChecklist.md)

3. **Check these patterns manually:**
   - [ ] All external calls follow Checks-Effects-Interactions (CEI)
   - [ ] `nonReentrant` on all functions that transfer tokens
   - [ ] No `tx.origin` — only `msg.sender` for auth
   - [ ] Access control on every state-modifying function
   - [ ] Custom errors instead of `require` strings
   - [ ] `SafeERC20` for all token transfers

4. **Add tests for every new code path** — aim for 100% branch coverage on critical paths.

5. **Gas profile your changes:**
   ```bash
   cd devio-contracts && REPORT_GAS=true npx hardhat test
   ```

---

## 📁 Repository Structure Quick Reference

```
/                          # Root — Next.js frontend
├── app/                   # Next.js App Router pages
│   ├── eth-skills/        # 🎓 Ethereum Skills portal (NEW)
│   ├── agents/            # Agent directory
│   ├── trading/           # Trading dashboard
│   └── api/               # Next.js API proxy routes
├── lib/                   # Shared TypeScript libraries
├── devio-x402-server/     # Express.js backend (ESM)
│   ├── routes/            # API route handlers
│   │   ├── eth-skills.js  # Ethereum Skills API (NEW)
│   │   └── ...
│   ├── lib/               # Server-side libraries
│   │   ├── eth-skills-data.js  # Skills catalog (NEW)
│   │   └── ...
│   └── middleware/        # x402, CORS, security
├── devio-contracts/       # Hardhat project
│   ├── contracts/         # Solidity source (canonical)
│   │   ├── DevioVault.sol # ERC-4626 vault (NEW)
│   │   └── ...
│   └── test/              # Hardhat test suites
├── docs/                  # Documentation
│   ├── SecurityChecklist.md  # (NEW)
│   ├── GAS_OPTIMIZATION.md   # (NEW)
│   ├── STANDARDS.md          # (NEW)
│   ├── DEVELOPER_GUIDE.md    # This file (NEW)
│   └── WALLET_PATTERNS.md    # (NEW)
├── scripts/               # Utility scripts
│   └── security-check.sh  # (NEW)
└── ml/                    # Python ML scam detection
```

---

## 📚 Learning Resources

| Resource | What You'll Learn |
|---|---|
| [ethskills.com](https://ethskills.com) | AI-agent-native Ethereum production skills — recommended starting point |
| [ethereum.org/developers](https://ethereum.org/en/developers/) | Canonical Ethereum documentation |
| [OpenZeppelin Contracts 5.x](https://docs.openzeppelin.com/contracts/5.x/) | Battle-tested smart contract libraries |
| [Hardhat Docs](https://hardhat.org/docs) | Development environment and testing |
| [Base Docs](https://docs.base.org) | Base L2 specifics |
| [docs/ARCHITECTURE.md](ARCHITECTURE.md) | D0XEDDEV full architecture diagram |
| [docs/CONTRACTS.md](CONTRACTS.md) | Detailed contract documentation |
| [docs/SECURITY.md](SECURITY.md) | Threat model and security practices |
