# Mainnet Deployed Contracts (Base)

*This file tracks all smart contracts deployed (or pending deployment) to Base Mainnet to prevent duplicate deployments. It covers the core ~16 custom contracts identified in the build artifacts.*

## 🟢 LIVE ON MAINNET

- **$DEVIO Token** (`DEVIO.sol`)
  - *Address:* `0x1a28785CbD22124007C49473912506cA420100ce`
  - *Status:* **LIVE** (Launched via Clanker)
  - *Launch TX:* `0x543bf215a8d8294b88aeb24c939b7fb03dcbf8b60c2334c1f0b01e6ce42a03b9`
  - *Note:* There is an older compiled artifact for `DevioToken.sol` and `DEVIO.sol`, but the active Clanker-launched token is `0x1a...00ce`. Do NOT redeploy the ERC20 token contract.

## 🟡 PENDING DEPLOYMENT (Compiled in Artifacts)

### Core Architecture
- **HandoffAnchor.sol** — Pending
- **DevioFlywheel.sol** — Pending
- **DevioStaking.sol** — Pending

### Multisig & Treasury (Security Framework)
- **DevioMultisigVault.sol** — Pending
- **DevioTreasuryManager.sol** — Pending
- **DevioTimelock.sol** — Pending

### Risk & Execution Guards
- **DevioRiskManager.sol** — Pending
- **DevioExecutionGuard.sol** — Pending
- **DevioEmergencyShutdown.sol** — Pending
- **DevioFallbackHandler.sol** — Pending

### LP & Factory
- **DevioTokenFactory.sol** — Pending
- **DevioLPLock.sol** — Pending

### Miscellaneous
- **DevioBadge.sol** — Pending
- **MockAerodromeRouter.sol** — (Testnet/Mock only — do NOT deploy to Mainnet)
- **MockERC20.sol** — (Testnet/Mock only — do NOT deploy to Mainnet)

## 📦 EXTERNAL DEPENDENCIES (Compiled but do not deploy directly)
*(The remaining ~60 contracts in artifacts are standard libraries that are compiled automatically as dependencies for our core contracts. We do not deploy these standalone.)*
- OpenZeppelin Contracts (ERC20, ERC20Votes, ERC20Permit, Ownable, etc.)
- Aerodrome / Uniswap V3 Interfaces (IUniswapV3Pool, ISwapRouter, etc.)
