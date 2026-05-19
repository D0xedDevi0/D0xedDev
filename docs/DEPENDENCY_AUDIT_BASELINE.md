# Dependency audit baseline

_Last updated: 2026-05-18_

This project intentionally keeps dependency security remediation surgical: prefer
safe direct bumps first, patch transitive packages through npm `overrides` only
when the package is a known standalone leaf/tooling dependency, document any
remaining audit debt, avoid broad major-version migrations in the same PR, and
keep product behavior unchanged.

## Current baseline after stabilization

### Root Next.js app

- `npm audit --audit-level=high`: **passes**.
- High/critical findings: **0**.
- Remaining moderate findings are still rooted in wallet/on-chain SDK transitive
  trees (`viem`/`ws`) and `next -> postcss`; forcing those through root-level
  overrides proved too broad for this PR. `next -> postcss` still advertises the
  unsafe breaking downgrade `next@9.3.3`.
- Remaining low findings: ethers v5 tree pulled transitively through Uniswap SDK
  packages. Fixing this requires upstream dependency movement rather than a safe
  transitive override.

### `devio-x402-server`

- `npm audit --audit-level=high`: **passes**.
- `npm audit --audit-level=moderate`: **passes**.
- Remaining findings: **0**.
- Applies targeted leaf/tooling overrides for `ws`, `path-to-regexp`,
  `fast-uri`, `follow-redirects`, `picomatch`, `postcss`, `defu`, and `vite`;
  these are covered by the x402 server unit test suite.
- The `vite@7.3.2` override requires Node `^20.19.0 || >=22.12.0`. This is
  codified via the `engines` field in `devio-x402-server/package.json` and the
  CI server jobs pin `node-version: "20.19"` (see `.github/workflows/ci.yml`)
  so installs/CI/deploys do not silently regress on older Node 20.x runtimes.

### `devio-contracts`

- `npm audit --audit-level=moderate`: **passes**.
- High/critical findings: **0**.
- Moderate findings: **0**.
- Remaining low findings require a Hardhat v3 / plugin v4 migration, which is a
  separate breaking-change lane.
- Applies targeted toolchain overrides for standalone transitive packages
  (`fast-uri`, `follow-redirects`, `picomatch`, `immutable`, `lodash`,
  `serialize-javascript`, `undici`, and `ws`) while keeping the Hardhat v2 lane
  intact.

## Follow-up lanes

1. Track upstream Next.js/PostCSS audit behavior before changing major Next.js
   versions.
2. Evaluate root wallet/on-chain SDK dependency movement (`viem`, WalletConnect,
   Reown, wagmi, x402, XMTP, Coinbase, Uniswap/ethers v5) separately from app
   behavior changes.
3. Plan a dedicated Hardhat v3 migration PR before trying to eliminate the final
   low-severity contract-toolchain findings.
