# 🛡️ D0XEDDEV Security Checklist

> **Sources:** [ethskills.com/security](https://ethskills.com/security) · [ethereum.org Smart Contract Security](https://ethereum.org/en/developers/docs/smart-contracts/security/)
>
> This checklist maps every contract in `devio-contracts/contracts/` to its security
> patterns, known attack vectors, and mitigations. Use it before every PR and audit.

---

## 📋 Contract Security Matrix

| Contract | ReentrancyGuard | Pausable | Ownable | AccessControl | SafeERC20 | Custom Errors |
|---|---|---|---|---|---|---|
| `DEVIO.sol` | ✅ | ✅ | ✅ | — | ✅ | ✅ |
| `DevioStaking.sol` | ✅ | ✅ | ✅ | — | ✅ | ✅ |
| `DevioFlywheel.sol` | ✅ | ✅ | ✅ | — | ✅ | ✅ |
| `DevioGovernor.sol` | — | — | — | ✅ (Governor) | — | — |
| `DevioTimelock.sol` | — | — | — | ✅ (TimelockController) | — | — |
| `DevioVault.sol` | ✅ | ✅ | ✅ | — | ✅ | ✅ |
| `DevioMultisigVault.sol` | ✅ | ✅ | ✅ | — | ✅ | ✅ |
| `DevioRiskManager.sol` | ✅ | ✅ | ✅ | — | ✅ | ✅ |
| `DevioEmergencyShutdown.sol` | ✅ | ✅ | ✅ | — | — | ✅ |
| `DevioExecutionGuard.sol` | ✅ | — | ✅ | — | — | ✅ |
| `DevioFallbackHandler.sol` | — | — | ✅ | — | — | ✅ |
| `DevioLPLock.sol` | ✅ | ✅ | ✅ | — | ✅ | ✅ |
| `DevioTreasuryManager.sol` | ✅ | ✅ | ✅ | — | ✅ | ✅ |
| `DevioTokenFactory.sol` | — | ✅ | ✅ | — | — | ✅ |
| `HandoffAnchor.sol` | — | — | ✅ | — | — | ✅ |
| `DevioBadge.sol` | — | ✅ | ✅ | — | — | ✅ |

---

## 🔐 Pre-Deployment Security Checklist

### 1. Access Control
- [ ] Every state-modifying function has explicit caller restriction (`onlyOwner`, `onlyRole`, or custom check)
- [ ] Owner transfer uses two-step pattern (Ownable2Step) for critical contracts
- [ ] Governance functions route through TimelockController with adequate delay
- [ ] No function exposed as `public` when it should be `external` or `internal`
- [ ] Constructor sets owner explicitly — never relies on default `msg.sender`

### 2. Reentrancy
- [ ] All functions that make external calls are protected by `ReentrancyGuard.nonReentrant`
- [ ] Checks-Effects-Interactions (CEI) pattern is followed:
  1. **Checks** — validate all inputs
  2. **Effects** — update contract state
  3. **Interactions** — make external calls / token transfers
- [ ] No cross-function reentrancy via shared state variables (e.g., `locked` flags)
- [ ] `SafeERC20.safeTransfer` / `safeTransferFrom` used for all token transfers

### 3. Integer Arithmetic
- [ ] Using Solidity 0.8.x built-in overflow/underflow protection (enabled by default)
- [ ] No explicit `unchecked` blocks unless gas optimization is proven necessary and safe
- [ ] Basis-points calculations use `(amount * bps) / 10_000` pattern (no truncation risk)
- [ ] Token amounts validated against contract's actual balance before transfer

### 4. Oracle & Price Manipulation
- [ ] TWAP oracles used instead of spot price where manipulation resistance is needed
- [ ] Slippage tolerance bounds applied to Aerodrome swaps (DevioFlywheel: 5% max)
- [ ] `block.timestamp` deadline set on all DEX interactions (prevents stale txs)
- [ ] Minimum output amounts enforced on swaps

### 5. Front-Running
- [ ] Commit-reveal pattern or private mempool considered for sensitive operations
- [ ] Slippage protection prevents sandwich attacks on Aerodrome swaps
- [ ] Nonce-based replay protection in DevioMultisigVault

### 6. Denial of Service (DoS)
- [ ] Loops over unbounded arrays avoided (use mappings + off-chain indexing)
- [ ] Emergency pause (`whenNotPaused`) available on all revenue-critical functions
- [ ] Rate limiting / cooldown periods applied (DevioStaking: 7-day unstake cooldown)

### 7. tx.origin
- [ ] `tx.origin` NOT used for authorization — only `msg.sender`
- [ ] `msg.sender` used for all access control and payment attribution

### 8. Flash Loans
- [ ] Vote-weight snapshots (ERC20Votes) prevent flash-loan governance attacks
- [ ] Staking cooldown period prevents same-block stake/unstake manipulation
- [ ] ERC-4626 vault uses virtual offset defense (OpenZeppelin default)

### 9. Proxy & Upgradeability
- [ ] No proxy pattern currently (all contracts are immutable implementations)
- [ ] If proxies are added: ERC-1967 standard, UUPS or TransparentUpgradeableProxy
- [ ] Storage collision audit required if proxies are introduced

### 10. Signature Verification
- [ ] `ethers.verifyMessage` (in x402 server) validates agent registration signatures
- [ ] EIP-2612 Permit uses EIP-712 domain separator with chainId to prevent replay
- [ ] Multi-sig signatures include nonce + deadline in their hash

---

## 🔍 Attack Vector Map by Contract

### DEVIO.sol
| Vector | Risk | Mitigation |
|---|---|---|
| Vesting manipulation | HIGH | `onlyOwner` creates schedules; no user-controlled schedule creation |
| Permit replay across chains | MED | EIP-712 domain separator includes `chainId` |
| Pause abuse | LOW | `onlyOwner` — DAO governance can unpause |
| Token rescue (other ERC20s) | LOW | `rescueERC20` explicitly blocks DEVIO itself |

### DevioStaking.sol
| Vector | Risk | Mitigation |
|---|---|---|
| Stake/unstake sandwich | HIGH | 7-day cooldown via `startUnstake` / `unstake` two-step |
| Flash-stake for tier boost | MED | Tier calculated at time of stake; no instant tier jump |
| Reentrancy on unstake | HIGH | `nonReentrant` + CEI on `unstake` |

### DevioFlywheel.sol
| Vector | Risk | Mitigation |
|---|---|---|
| Sandwich attack on swap | HIGH | `SLIPPAGE_TOLERANCE_BPS = 500` (5% max slippage) |
| Reentrancy on `processBurn` | HIGH | `nonReentrant` modifier |
| BPS out of range | MED | `BpsOutOfRange` custom error rejects values > 10,000 |
| USDC draining | LOW | `processBurn` pulls exact calculated amount; no free pull |

### DevioMultisigVault.sol
| Vector | Risk | Mitigation |
|---|---|---|
| Signature replay | HIGH | Nonce + deadline in hash; nonce increments on execution |
| Threshold bypass | HIGH | Requires exactly `threshold` valid, unique signer signatures |
| ETH reentrancy | MED | `nonReentrant` on `executeTransaction` |

---

## 📋 Audit Report Template

```markdown
# D0XEDDEV Smart Contract Audit — [Date]
**Auditor:** [Name / Firm]
**Scope:** [List contracts]
**Solidity version:** 0.8.26
**OpenZeppelin version:** 5.x

## Summary
- Critical: 0
- High: 0
- Medium: 0
- Low: 0
- Informational: 0

## Findings
### [ID]-[SEVERITY]: [Title]
**Contract:** `ContractName.sol`
**Location:** `function name()`, line N
**Description:** ...
**Impact:** ...
**Recommendation:** ...
**Status:** Open / Acknowledged / Fixed

## Conclusion
[Summary of overall security posture]
```

---

## 🤖 Automated Security Check

Run the automated scanner from the repo root:

```bash
bash scripts/security-check.sh
```

This script checks for `tx.origin` usage, missing `nonReentrant`, unchecked external calls,
and other common Solidity pitfalls across all contracts in `devio-contracts/contracts/`.

---

## 📚 References

- [ethskills.com/security](https://ethskills.com/security) — AI-agent-native security curriculum
- [ethereum.org Smart Contract Security](https://ethereum.org/en/developers/docs/smart-contracts/security/)
- [OpenZeppelin Security Docs](https://docs.openzeppelin.com/contracts/5.x/security)
- [SWC Registry](https://swcregistry.io/) — Smart Contract Weakness Classification
- [Consensys Solidity Best Practices](https://consensys.github.io/smart-contract-best-practices/)
