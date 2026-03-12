# ⛽ D0XEDDEV Gas Optimization Guide

> **Sources:** [ethskills.com/gas](https://ethskills.com/gas) · [ethereum.org Gas Docs](https://ethereum.org/en/developers/docs/gas/)
>
> This document catalogs all gas optimization patterns applied in D0XEDDEV smart contracts
> and explains L2-specific gas considerations for deployment on Base Mainnet.

---

## 🔧 Patterns Used in D0XEDDEV Contracts

### 1. Custom Errors (saves ~50–200 gas per revert)

Instead of `require(condition, "String message")`, D0XEDDEV contracts use custom errors:

```solidity
// ❌ Old style — requires storing + decoding the string (~200+ gas overhead)
require(amount > 0, "ZeroAmount");

// ✅ D0XEDDEV style — custom error (selector = 4 bytes, minimal encoding cost)
error ZeroAmount();
if (amount == 0) revert ZeroAmount();
```

**Contracts using custom errors:** DEVIO.sol, DevioStaking.sol, DevioFlywheel.sol, DevioVault.sol, DevioMultisigVault.sol, DevioRiskManager.sol, DevioEmergencyShutdown.sol, DevioExecutionGuard.sol, DevioLPLock.sol, HandoffAnchor.sol

---

### 2. Immutable Variables (saves 1 SLOAD = 2,100 gas per access after Berlin)

State variables set once in the constructor and never changed should be `immutable`:

```solidity
// ❌ Regular state variable — costs 2,100 gas (cold) per SLOAD
IERC20 public devioToken;

// ✅ Immutable — baked into bytecode, accessed at stack cost (3 gas)
IERC20 public immutable devioToken;
```

**Used in:** DevioStaking.sol (`devioToken`), DevioFlywheel.sol (`devio`, `usdc`, `aerodromeRouter`, `aerodromeFactory`), DevioVault.sol (inherited from ERC4626)

---

### 3. Constants (zero storage cost)

Values known at compile time should be `constant`:

```solidity
// ✅ Constants are embedded in bytecode — zero SLOAD cost
uint256 public constant TOTAL_SUPPLY = 1_000_000_000 * 1e18;
uint256 public constant COOLDOWN_PERIOD = 7 days;
uint256 public constant MAX_BPS = 10_000;
address public constant BURN_ADDRESS = address(0xdead);
```

**Used in:** DEVIO.sol (`TOTAL_SUPPLY`), DevioStaking.sol (`COOLDOWN_PERIOD`, tier thresholds), DevioFlywheel.sol (`BURN_ADDRESS`, `MAX_BPS`, `SLIPPAGE_TOLERANCE_BPS`)

---

### 4. `calldata` vs `memory` Parameters (saves ~100–300 gas for arrays/structs)

For external functions that receive arrays or structs, use `calldata` instead of `memory`
to avoid copying the data from calldata into memory:

```solidity
// ❌ memory — data is copied from calldata into memory
function processRoutes(IAerodromeRouter.Route[] memory path) external { ... }

// ✅ calldata — data is read directly from calldata (no copy)
function processRoutes(IAerodromeRouter.Route[] calldata path) external { ... }
```

DevioFlywheel.sol passes route arrays to Aerodrome using memory (necessary as the array
is constructed in-function, not passed in from outside).

---

### 5. Storage Packing (saves 1 SSTORE per packed slot)

Solidity packs consecutive variables that fit in a 32-byte slot. Order your struct fields
by ascending type size to maximize packing:

```solidity
// ❌ Wastes slots — each takes a full 32 bytes even though they're smaller
struct Bad {
    uint256 amount;   // slot 0 (full)
    address owner;    // slot 1 (uses 20 bytes but takes full slot)
    bool active;      // slot 2 (uses 1 byte but takes full slot)
}

// ✅ Packed — owner + active share a single 32-byte slot
struct VestingSchedule {
    uint256 totalAmount;      // slot 0 (full)
    uint256 releasedAmount;   // slot 1 (full)
    uint256 startTime;        // slot 2 (full)
    uint256 cliffDuration;    // slot 3 (full)
    uint256 vestingDuration;  // slot 4 (full)
}
```

D0XEDDEV's `VestingSchedule` in DEVIO.sol uses all `uint256` fields (no packing needed).
Future structs should order smaller types after `uint256` fields.

---

### 6. Avoid Redundant SLOAD / SSTORE in Loops

When iterating, cache storage variables in local (stack) variables:

```solidity
// ❌ Reads totalStaked from storage on EVERY iteration
for (uint256 i = 0; i < users.length; i++) {
    emit Snapshot(users[i], totalStaked);
}

// ✅ Cache once — single SLOAD
uint256 _totalStaked = totalStaked;
for (uint256 i = 0; i < users.length; i++) {
    emit Snapshot(users[i], _totalStaked);
}
```

---

### 7. Events vs Storage (off-chain indexing)

Use events for historical data that doesn't need to be read on-chain:

```solidity
// ✅ HandoffAnchor.sol — emits events only, zero persistent storage cost
event TaskAnchored(bytes32 indexed taskHash, address indexed agent, uint256 timestamp);

function anchorTask(bytes32 taskHash) external onlyOwner {
    emit TaskAnchored(taskHash, msg.sender, block.timestamp);
    // No SSTORE — off-chain indexer captures the event
}
```

---

## ⚡ L2-Specific Gas Considerations (Base / OP Stack)

### L1 Data Fee Component

Base (OP Stack Bedrock) charges two fee components:
1. **L2 execution fee** — standard gas × L2 base fee (very low, ~0.001 gwei)
2. **L1 data fee** — depends on the compressed calldata size published to Ethereum L1

Formula (simplified):
```
L1 fee = (L1 base fee + L1 blob base fee) × tx.data.compressed_size × overhead_scalar
```

**Impact:** Calldata-heavy transactions (large arrays, long strings) cost more on L2 than
on L1 in proportion to execution gas. Keep calldata lean.

### Calldata Compression Benefits

Base compresses calldata using Brotli before publishing to L1. Zero bytes (0x00) compress
better than non-zero bytes:
- Prefer `address(0)` and zero amounts where valid (cheaper calldata)
- Avoid long revert strings (compressed well, but custom errors still preferred)
- ABI encoding of `uint256(0)` = 32 zero bytes = highly compressible

### Base Sepolia vs Mainnet Gas Differences

| | Base Mainnet | Base Sepolia |
|---|---|---|
| L2 base fee | Market-driven (~0.001–0.05 gwei) | Fixed (often 0) |
| L1 data fee | Based on Ethereum Mainnet L1 fees | Based on Sepolia L1 fees (very low) |
| Practical cost | ~0.01–0.10 USD per complex tx | Near-zero |

**Implication:** Gas tests on Sepolia may underestimate mainnet cost. Always gas-profile
on a Base Mainnet fork before deployment.

### Hardhat Gas Reporting

```bash
cd devio-contracts
REPORT_GAS=true npx hardhat test
```

This outputs a gas report for all test transactions, useful for profiling contract changes.

---

## 📊 Benchmark Comparisons

| Pattern | Gas Cost | D0XEDDEV Usage |
|---|---|---|
| `require("string")` revert | ~200+ gas overhead | ❌ Not used (custom errors instead) |
| `revert CustomError()` | ~50 gas overhead | ✅ All contracts |
| Cold SLOAD (storage read) | 2,100 gas | Minimized via `immutable` |
| Warm SLOAD | 100 gas | Cached in locals when in loops |
| SSTORE (storage write, new) | 20,000 gas | Minimized; batched where possible |
| SSTORE (update existing slot) | 2,900 gas | Normal state updates |
| Event emission | ~375 gas + data | Used for off-chain indexing (HandoffAnchor) |
| `address(0xdead)` transfer | ~25,000–35,000 gas | DevioFlywheel burn |

---

## 📚 References

- [ethskills.com/gas](https://ethskills.com/gas) — AI-agent-native gas optimization curriculum
- [ethereum.org Gas Documentation](https://ethereum.org/en/developers/docs/gas/)
- [Base Gas Fees (OP Stack Bedrock)](https://docs.base.org/fees/)
- [EIP-1559: Fee Market Change](https://eips.ethereum.org/EIPS/eip-1559)
- [Solidity Custom Errors](https://soliditylang.org/blog/2021/04/21/custom-errors/)
