# d0xeddev-contracts (Foundry)

Foundry mirror of the D0xedDev ERC721A identity-mint contract. The canonical
Hardhat project lives in [`devio-contracts/`](../devio-contracts); this project
provides fast Foundry builds, gas reports, and Solidity-native tests.

## Setup

Dependencies are pinned in `foundry.lock` and **not vendored** (the `lib/`
directory is gitignored). Install them once:

```bash
export PATH=/opt/data/.foundry/bin:$PATH   # or wherever foundry is installed
forge install foundry-rs/forge-std@v1.16.2 \
              OpenZeppelin/openzeppelin-contracts@v5.0.2 \
              chiru-labs/ERC721A@v4.3.0
```

## Build / test / gas

```bash
forge build
forge test
forge test --gas-report
```

## Layout

| Path | Purpose |
|---|---|
| `contracts/D0xedDev.sol` | ERC721A + ERC721AQueryable + IERC2981 identity mint (kept in sync with the Hardhat copy) |
| `test/D0xedDev.t.sol` | Foundry test suite (7 tests) |
| `script/GasProbe.s.sol` | Gas probe script |
| `remappings.txt` | erc721a / @openzeppelin / forge-std remappings |
| `foundry.lock` | Pinned dependency revisions |

Deployment size: ~9,038 bytes (well under the 24,576-byte EIP-170 limit).
