# Dependency security residual

Recorded 2026-11-22. Updated **2026-11-24** — the override-pin pass.

Counting note: Dependabot alerts are **per advisory per affected package** (the
GitHub number under Security → Dependabot); `npm audit` counts **per advisory
node**. They are never the same figure. This doc quotes the Dependabot count
because that is what is visible in the repo UI.

## 2026-11-24 result (this pass)

**226 open alerts → 40** (down 186, an 82% cut). **Criticals 3 → 1, and that 1 is
a version-string false positive** — `@openzeppelin/contracts` TimelockController
(GHSA-fg47-3c2x-m2wr) is `>=3.3.0, <3.4.2` vulnerable while the installed
`3.4.2-solc-0.7` *is* 3.4.2; only its `-solc-0.7` prerelease suffix makes
Dependabot parse it as `<3.4.2`. The real criticals (request-path `proxy-addr`
and the `tar` dev node) are both cleared.

| Workspace | alerts before | remaining |
|---|---|---|
| repo root (`package-lock.json`) | 126 | 31 |
| `devio-x402-server` | 48 | 3 |
| `devio-contracts` | 28 | 5 |
| `devio-wallet` | 24 | 1 |

## What changed (this pass)

The prior pass concluded the remaining nodes were "nested copies their parents
pin, so a root-level update cannot move them." That was the wrong diagnosis.
The true cause: the workspaces' **own `overrides` blocks pinned the vulnerable
versions by name** — `"fast-uri": "3.1.2"`, `"follow-redirects": "1.16.0"`,
`"postcss": "8.5.10"`, `"vite": "7.3.6"` (x402-server), `"fast-uri": "3.1.6"`
(root), `"adm-zip": "0.6.0"` (contracts). An override outranks `npm update` and
`npm audit fix`, so nothing was moveable until those pins were raised.

- **Removed `utilia-solana-agent`** (root `dependencies`, `^0.5.8`). Unused —
  `git grep` finds no import and `git log -S` shows the string only ever
  touched `package.json`/lockfiles, never source. It ships an opaque bundled
  tree that neither a global nor a parent-scoped `overrides` reaches (both
  verified), and it was the sole carrier of the request-path `proxy-addr`
  2.0.7 **critical** plus ~40 advisories (`ip-address`,
  `@modelcontextprotocol/sdk`, `@x402/svm`, `@x402/mcp`, `hono`,
  `@hono/node-server`, `qs`, `ajv`, a nested `fast-uri`).
  **Restore:** `npm i utilia-solana-agent@^0.5.8`.
- **Raised the stuck pins**: `fast-uri` 3.1.6→`^3.1.7` / 3.1.2→`^3.1.7`,
  `follow-redirects` 1.16.0→`^1.16.2`, `postcss` 8.5.10→`^8.5.18`,
  `vite` 7.3.6→`^7.3.7`, `adm-zip` 0.6.0→`^0.6.1`.
- **Added same-major overrides**: `tar ^7.5.21`, `smol-toml ^1.7.1`,
  `zod@^4 ^4.6.6`, `js-yaml ^4.3.2`, `minimatch@^10 ^10.2.3`,
  `path-to-regexp@^6 6.3.0` + `@^8 8.4.0`, `qs >=6.16.1`, `ajv@^8 ^8.18.0`,
  `hono ^4.13.16`, `@tootallnate/once ^2.0.1`, `undici@^6 ^6.29.1` +
  `@^7 ^7.30.1`; wallet `axios ^1.20.0` / `follow-redirects ^1.16.2`;
  contracts `brace-expansion@^2 2.1.7`, `undici ^6.29.1`, `js-yaml ^4.3.2`,
  `serialize-javascript ^7.1.3`; x402 `effect ^3.22.1`, `axios ^1.20.0`.
- **Lockfile-only, zero downgrades** — verified against a pre-pass backup with a
  downgrade guard (0 downgraded). `package.json` changed only where overrides
  were raised/added or the unused dep removed.

## Do not

- **Do not run `npm audit fix` at the repo root** — confirmed again this pass:
  its "fix" is to downgrade 12 wallet-stack packages (`wagmi` 2.19.5→2.15.0,
  `@coinbase/wallet-sdk` 4.3.6→4.3.0, `@uniswap/v3-sdk` 3.31.3→3.29.1, …) to
  clear 4 advisories that a version *below* the declared range "fixes".
- **Do not `npm update --package-lock-only` at root** expecting it to move these
  — it re-shuffles severity counts (measured 89→93 the wrong way) because the
  overrides are authoritative.
- **Do not add a `proxy-addr`/`ip-address`/`@modelcontextprotocol/sdk` override
  (global or `utilia-solana-agent`-scoped)** — both forms are confirmed
  un-biteable against that bundled tree; only removing the package worked.
- **Do not `npm dedupe`** for this.

## Accepted residual (40) — each needs a real migration or is vendor-pinned

- **undici (18)** — dev-only, under the `vercel` CLI. `@vercel/node@32.0.0`
  (current latest at time of writing) still pins `undici 5.28.4`, which has open
  advisories and no patched 5.x release (5.x is EOL). No upstream fix exists; the
  only "clear" is forcing undici 6/7 into a vendor tool that declares 5.x.
- **@openzeppelin/contracts (5)** — pinned `3.4.2-solc-0.7` deliberately by
  `@uniswap/v3-periphery` / `v3-staker` / `swap-router-contracts` (Solidity
  source for solc 0.7). Cannot move without breaking Uniswap v3 imports. The one
  **critical** here (TimelockController GHSA-fg47-3c2x-m2wr, `>=3.3.0, <3.4.2`) is
  a false positive — the installed `3.4.2-solc-0.7` is already at patched 3.4.2,
  and only its `-solc-0.7` prerelease tag makes npm/Dependabot parse it as older.
  The other four (high/medium) are genuine but need the Uniswap-breaking 3→4 major.
- **zod (4)** — `@reown/appkit-wallet` 3.22.4 and the wallet's 3.25.76 need a
  zod v3→v4 migration inside the wallet stack — a real migration project.
- **minimatch (2)** — 3.1.5 under eslint/@ts-morph (patched is 10.x/11.x, a
  major) and 10.2.6 under @vercel/nft/@sentry (patched 11.x).
- **glob (2)** — 10.x/12.x under the hardhat/vercel dev trees (patched 14.x, major).
- **decode-uri-component (2)** — 0.2.2 → 0.5.x is a breaking rename to named
  exports; on the wallet request path, left rather than break the wallet.
- **@fastify/busboy (2)** — 2.1.1 → 3.1.x (major), transitive via undici 5/6.
- **elliptic (2, no-fix)** — root + contracts; an advisory with no patched
  version published (hardhat argues it is unreachable).
- **deepmerge-ts (1)** — 7.x → 8.0.0, pinned by prisma 6 (fix = prisma 7 major).
- **vitest (1)**, **diff (1)** — dev-toolchain major bumps.

## Verification

`scripts/run-all-tests.sh` on the final lockfiles → **96 pass / 0 fail /
2 skipped**. Downgrade guard → **0 downgrades**. The production deploy builds
`npm ci` off these lockfiles inside `node:20-bookworm-slim`; the 10-minute
deploy loop is the surviving build gate.
