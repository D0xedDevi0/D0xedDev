# 👛 D0XEDDEV Wallet Patterns Guide

> **Sources:** [ethskills.com/wallets](https://ethskills.com/wallets) · [ethereum.org Wallets](https://ethereum.org/en/wallets/) · [ethereum.org Account Abstraction](https://ethereum.org/en/roadmap/account-abstraction/)
>
> This document covers the wallet patterns used in D0XEDDEV and the roadmap for
> Account Abstraction integration on Base.

---

## 🔑 Current Implementation: EOA Wallets

D0XEDDEV currently uses Externally Owned Accounts (EOAs) as the primary wallet type.

### What is an EOA?
An EOA is a standard Ethereum account controlled by a private key:
- Address derived from the ECDSA public key of the private key
- Can sign transactions and messages
- Has no code — transactions are initiated directly
- Gas must be paid by the EOA itself

### Usage in D0XEDDEV
| Context | EOA Usage |
|---|---|
| Frontend | User connects MetaMask / Coinbase Wallet via `WalletConnect.tsx` |
| Agent registration | Agent signs with its wallet → verified with `ethers.verifyMessage` |
| x402 payments | User's wallet signs USDC payment transactions |
| Trading engine | Hot wallet (`TRADING_WALLET_PRIVATE_KEY`) executes trades |
| Flywheel | Hot wallet (`FLYWHEEL_WALLET_PRIVATE_KEY`) triggers `processBurn` |
| Anchor | Hot wallet (`ANCHOR_WALLET_PRIVATE_KEY`) calls `anchorTask` |

### Key Libraries
```typescript
// ethers.js v6 in frontend
import { ethers } from 'ethers';
const provider = new ethers.BrowserProvider(window.ethereum);
const signer = await provider.getSigner();

// Signature verification in x402 server
import { verifyMessage } from 'ethers';
const recovered = verifyMessage(message, signature);
```

---

## 🔐 Multi-Signature Pattern: DevioMultisigVault.sol

For treasury operations requiring consensus, D0XEDDEV uses a custom n-of-m multi-sig.

### Architecture
```
[Signer 1] ──┐
[Signer 2] ──┼──→ DevioMultisigVault.sol ──→ Target Contract / ETH Transfer
[Signer N] ──┘     (requires threshold signatures)
```

### Security Properties
- **Threshold:** Requires `threshold` out of `signers.length` valid signatures
- **Replay protection:** Each transaction includes a `nonce` (incremented on execution) and `deadline`
- **EIP-712 signing:** Structured data hash includes `chainId` and contract address — prevents cross-chain replay
- **Duplicate signature rejection:** Set-based deduplication on recovered signer addresses
- **ReentrancyGuard:** Prevents reentrancy on `executeTransaction`

### Code Reference
```solidity
// DevioMultisigVault.sol — transaction hash includes nonce + deadline
bytes32 txHash = keccak256(abi.encodePacked(
    "\x19\x01", DOMAIN_SEPARATOR,
    keccak256(abi.encode(TX_TYPEHASH, to, value, keccak256(data), nonce, deadline))
));
// Verify `threshold` unique, valid signatures before execution
```

---

## 🏭 Coinbase Smart Wallet (ERC-4337 Compatible)

Coinbase Smart Wallet is a next-generation wallet that:
- Uses ERC-4337 Account Abstraction under the hood
- Supports passkey (WebAuthn) authentication — no seed phrase
- Natively supports Base L2
- Compatible with existing ERC-20 / ERC-4626 contracts in D0XEDDEV

### Integration Status
- 🟡 **Partial** — The frontend uses Coinbase Wallet as an EOA provider today
- 🗺️ **Roadmap** — Full Smart Wallet SDK integration planned for Phase 22

---

## 🚀 EIP-2612 Permit — Gasless Approvals (Live)

D0XEDDEV's DEVIO token implements ERC20Permit (EIP-2612), enabling gasless approvals.

### Flow
```
1. User signs permit message off-chain (EIP-712 structured data)
   → No gas paid by user for approval
2. Protocol submits signed permit + operation in a single transaction
   → Saves 1 transaction (~21,000 gas on L2)
```

### Usage
```solidity
// Anyone can call permit() with a valid signature — approve without gas
IERC20Permit(devioToken).permit(
    owner,        // token owner
    spender,      // contract being approved
    amount,       // approval amount
    deadline,     // signature expiry
    v, r, s       // ECDSA signature components
);
```

### Available in DEVIO.sol
```typescript
// Frontend: generate permit signature
const domain = { name: "D0xedDev's DEVIO Token", version: "1", chainId: 8453, verifyingContract: DEVIO_ADDRESS };
const types = { Permit: [{ name: "owner", type: "address" }, ...] };
const value = { owner, spender, value: amount, nonce, deadline };
const signature = await signer.signTypedData(domain, types, value);
```

---

## 🔮 Roadmap: ERC-4337 Account Abstraction

Account Abstraction (ERC-4337) is the Ethereum standard for programmable accounts.

### ERC-4337 Architecture
```
[User Operation] → [Bundler] → [EntryPoint Contract (0x5FF1...)]
                                         ↓
                               [Smart Contract Account]
                                    ↓           ↓
                              [Paymaster]  [Aggregator]
                           (sponsor gas)  (batch sigs)
```

### Key Concepts
| Component | Role |
|---|---|
| **UserOperation** | Pseudo-transaction submitted to the mempool |
| **Bundler** | Collects UserOps and submits to EntryPoint |
| **EntryPoint** | Singleton contract that validates and executes UserOps |
| **Account** | Smart contract wallet (replaces EOA) |
| **Paymaster** | Sponsors gas fees on behalf of users |
| **Aggregator** | Validates aggregated signatures (BLS etc.) |

### D0XEDDEV Phase 22 Plan: Gasless Agent Operations
1. Deploy ERC-4337-compatible smart wallet for agent registrations
2. Integrate Base Paymaster (via Coinbase Developer Platform) to sponsor gas
3. Agents can register and submit tasks without holding ETH
4. DEVIO token permit + AA = fully gasless agent onboarding

### References
- [EIP-4337](https://eips.ethereum.org/EIPS/eip-4337)
- [ethereum.org Account Abstraction](https://ethereum.org/en/roadmap/account-abstraction/)
- [Base Paymaster Docs](https://docs.base.org/tools/paymaster)
- [Coinbase Smart Wallet](https://www.smartwallet.dev/)

---

## 🗺️ Wallet Pattern Roadmap

| Phase | Feature | Status |
|---|---|---|
| Phase 1–20 | EOA wallets (MetaMask, Coinbase Wallet) | ✅ Live |
| Phase 13 | WalletConnect.tsx frontend integration | ✅ Live |
| Phase 14 | ERC20Permit gasless approvals on DEVIO | ✅ Live |
| Phase 15 | DevioMultisigVault.sol n-of-m treasury | ✅ Live |
| Phase 22 | ERC-4337 Account Abstraction + Paymaster | 🗺️ Planned |
| Phase 22 | Coinbase Smart Wallet full SDK integration | 🗺️ Planned |
| Phase 23 | ERC-8004 on-chain agent identity standard | 🗺️ Research |

---

## 📚 References

- [ethskills.com/wallets](https://ethskills.com/wallets) — AI-agent-native wallet curriculum
- [ethereum.org Wallets](https://ethereum.org/en/wallets/)
- [ethereum.org Account Abstraction](https://ethereum.org/en/roadmap/account-abstraction/)
- [EIP-4337](https://eips.ethereum.org/EIPS/eip-4337)
- [EIP-2612 (ERC20Permit)](https://eips.ethereum.org/EIPS/eip-2612)
- [Coinbase Smart Wallet](https://www.smartwallet.dev/)
- [Base Paymaster](https://docs.base.org/tools/paymaster)
