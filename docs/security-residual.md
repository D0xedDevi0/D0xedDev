# Dependency security residual

Recorded 2026-11-22. Updated **2026-11-24** — the override-pin + unused-carrier pass.

Counting note: Dependabot alerts are **per advisory per affected package** (the
GitHub number under Security → Dependabot); `npm audit` counts **per advisory
node**. They are never the same figure. This doc quotes the Dependabot count
because that is what is visible in the repo UI.

## 2026-11-24 result (this pass)

**226 open alerts → 20** (down 206, a 91% cut). **Criticals 3 → 1, and that 1 is
a version-string false positive** — `@openzeppelin/contracts` TimelockController
(GHSA-fg47-3c2x-m2wr) is `>=3.3.0, <3.4.2` vulnerable while the installed
`3.4.2-solc-0.7` *is* 3.4.2; only its `-solc-0.7` prerelease suffix makes
Dependabot parse it as `<3.4.2`. The real criticals (request-path `proxy-addr`
and the `tar` dev node) are both cleared.

| Workspace | alerts before | remaining |
|---|---|---|
| repo root (`package-lock.json`) | 126 | 11 |
| `devio-x402-server` | 48 | 3 |
| `devio-contracts` | 28 | 5 |
| `devio-wallet` | 24 | 1 |

## What changed (this pass)

Two root causes, both the same shape — a vulnerable version pinned by something
`npm update` cannot move:

**(1) The workspaces' own `overrides` pinned the vulnerable versions by name.**
Invisible to `npm audit`, and exactly why `npm audit fix` and `npm update` both
"did nothing" — an override outranks them. Raised to patched versions:
`fast-uri` 3.1.6→`^3.1.7` and 3.1.2→`^3.1.7`, `follow-redirects`
1.16.0→`^1.16.2`, `postcss` 8.5.10→`^8.5.18`, `vite` 7.3.6→`^7.3.7`, `adm-zip`
0.6.0→`^0.6.1`. Then added same-major overrides: `tar ^7.5.21`,
`smol-toml ^1.7.1`, `zod@^4 ^4.6.6`, `js-yaml ^4.3.2`, `minimatch@^10 ^10.2.3`,
`path-to-regexp@^6 6.3.0` + `@^8 8.4.0`, `qs >=6.16.1`, `ajv@^8 ^8.18.0`,
`hono ^4.13.16`, `@tootallnate/once ^2.0.1`, `undici@^6 ^6.29.1` + `@^7 ^7.30.1`,
wallet `axios ^1.20.0` / `follow-redirects ^1.16.2`, contracts
`brace-expansion@^2 2.1.7`, `undici ^6.29.1`, `js-yaml ^4.3.2`,
`serialize-javascript ^7.1.3`, x402 `effect ^3.22.1`, `axios ^1.20.0`.

**(2) An unused carrier shipped the vulnerable tree — remove it.** Two packages
were declared but never imported; each was the sole carrier of a whole cluster,
and neither a global nor a parent-scoped `overrides` can reach into a bundled
nested tree:

- **`utilia-solana-agent`** (root `dependencies`, `^0.5.8`) — the request-path
  `proxy-addr` **critical** plus ~40 advisories. `git grep` finds no import and
  `git log -S` shows the string only ever touched manifests. Restore with
  `npm i utilia-solana-agent@^0.5.8`.
- **`vercel`** (root `devDependencies`, `^58.9.0`) — the entire `@vercel/*`
  subtree: `@vercel/node` (undici 5.28.4), `@vercel/sandbox`, `@vercel/blob`,
  and the top-level undici 5.29.0 — i.e. all 18 remaining undici alerts plus
  `@fastify/busboy`. Nothing invokes the CLI (no `vercel.json`, no CLI call in
  any script/workflow/Dockerfile/compose; the Vercel.com deploy is
  git-integration and the VPS deploy is Docker). `@vercel/analytics` and
  `@vercel/speed-insights` are direct runtime deps and are unaffected.
  378 packages drop from the lock. Restore with `npm i -D vercel@^58.9.0`.

Lockfile-only, **zero downgrades** (verified against a pre-pass backup with a
downgrade guard). Tests: **96 pass / 0 fail / 2 skipped**.

## Do not

- **Do not run `npm audit fix` at the repo root** — its "fix" is to downgrade 12
  wallet-stack packages (`wagmi` 2.19.5→2.15.0, `@coinbase/wallet-sdk`
  4.3.6→4.3.0, `@uniswap/v3-sdk` 3.31.3→3.29.1, …) to clear 4 advisories.
- **Do not re-add `utilia-solana-agent` or the `vercel` CLI** without purpose —
  each instantly reinstates its cluster.
- **Do not `npm update --package-lock-only` at root** expecting movement — the
  overrides are authoritative (measured 89→93 the wrong way).
- **Do not add a `proxy-addr`/`ip-address`/`@modelcontextprotocol/sdk` override**
  (global or scoped) — confirmed un-biteable against a packaged bundle.
- **Do not `npm dedupe`** for this.

## Accepted residual (20) — each needs a real migration or is a false positive

- **@openzeppelin/contracts (5)** — pinned `3.4.2-solc-0.7` deliberately by
  `@uniswap/v3-periphery` / `v3-staker` / `swap-router-contracts` (Solidity
  source for solc 0.7). The one **critical** (TimelockController
  GHSA-fg47-3c2x-m2wr, `>=3.3.0, <3.4.2`) is a false positive — installed
  `3.4.2-solc-0.7` is already at patched 3.4.2, and only its `-solc-0.7`
  prerelease tag makes npm/Dependabot parse it as older. The other four
  (high/medium) are genuine but need the Uniswap-breaking 3→4 major.
- **zod (4)** — `@reown/appkit-wallet` 3.22.4 and the wallet's 3.25.76 need a
  zod v3→v4 migration inside the wallet stack — a real migration project.
- **minimatch (2)** — 3.1.5 under eslint/@ts-morph (patched 10.x/11.x, a major).
- **glob (2)** — hardhat dev tree (patched 14.x, a major).
- **decode-uri-component (2)** — 0.2.2 → 0.5.x is a breaking rename to named
  exports; on the wallet request path, left rather than break the wallet.
- **elliptic (2, no-fix)** — root + contracts; advisory with no patched version
  published.
- **deepmerge-ts (1)** — 7.x → 8.0.0, pinned by prisma 6 (fix = prisma 7 major).
- **vitest (1)**, **diff (1)** — dev-toolchain major bumps.

## Verification

`scripts/run-all-tests.sh` → **96 pass / 0 fail / 2 skipped**. Downgrade guard →
**0 downgrades**. The production deploy builds `npm ci` off these lockfiles
inside `node:20-bookworm-slim`; the deploy loop is the surviving build gate.

## 2026-12-24 addendum — Python (pip-audit) residual

`pip audit (ml/)` had been red on `main` since at least 2026-12-22 on
**CVE-2026-92786 / GHSA-fhjh-xqqj-cjf5** — *LightGBM through 4.7.0, out-of-bounds
write via crafted model file* (CVSS v4 `AV:L/AC:L/PR:N/UI:P`, so: requires
loading an attacker-supplied model locally). **No fixed release exists yet**
(OSV `last_affected: 4.7.0`), so there is nothing to bump and the gate could only
ever stay red. Accepted, scoped, and documented inline in
`.github/workflows/security-audit.yml` via `--ignore-vuln CVE-2026-92786`.

Why it's acceptable here: `ml/` only loads models trained and stored in-repo
(`ml/models/`); no user-uploaded or third-party model artifacts are parsed.
Drop the ignore as soon as LightGBM ships a fix (Dependabot will open the PR on
`lightgbm`).
