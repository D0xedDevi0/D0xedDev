# Dependency security residual

Recorded 2026-11-22, updated **2026-11-23** (triage pass over the Dependabot report on
the private repo). Everything below is *deliberately* left open; none of it is pending
work that was forgotten. Read this before re-running anything from the "do not" sections.

Current state — `npm audit --json`, off the lockfiles:

| Workspace | total | critical | high | moderate | low |
|---|---|---|---|---|---|
| repo root | 93 | 2 | 55 | 19 | 17 |
| `devio-x402-server` (production payments) | 16 | **0** | 13 | 3 | 0 |
| `devio-contracts` (dev toolchain) | 29 | 0 | 17 | 3 | 9 |

Audit counts are **per advisory node**, Dependabot's are **per affected package**; the
GitHub number (243) also includes the Python (`ml/requirements.txt`) and
GitHub Actions ecosystems, which this pass did not audit. Never quote one as the other.

## Fixed 2026-11-23 (this pass)

A surgical, upgrade-only set — chosen over `npm audit fix` (see "do not" below).

| Workspace | Package | From -> To | Why |
|---|---|---|---|
| root | `body-parser` | 2.3.0 -> 2.4.0 | DoS via trailing bytes, vulnerable range `2.0.0 - 2.3.0` |
| root | `brace-expansion` (+6 nested copies under `eslint`, `glob`, `@vercel/nft`, `@ts-morph`) | 1.1.18 -> 1.1.22, 2.1.4 -> 2.1.8 | quadratic expansion of `{a},b}` rewrites |
| root | `source-map-js` | 1.2.1 -> 1.2.4 | event-loop DoS via indexed source maps |
| `devio-x402-server` | `proxy-addr` | **2.0.7 -> 2.0.8** | **the request-path critical** (IP spoofing via IPv4-mapped IPv6 trust subnet) — this is the copy the paid x402 endpoints actually serve |
| `devio-x402-server` | `@x402/core`, `evm`, `express`, `extensions` | 2.21.0 -> 2.32.0 | carriers of vulnerable `zod`; 2.32.0 depends on `zod ^4.6.6` |
| `devio-x402-server` | `express` | 5.2.1 -> 5.3.0 | satisfies `@x402/express`'s declared `^5.3.0`; hoists the patched `proxy-addr` |
| `devio-x402-server` | `nanoid`, `qs`, `content-disposition`, `content-type`, `body-parser`, `source-map-js` | patch bumps | same-major advisories |

Result: `devio-x402-server` critical 1 -> **0**, high 20 -> 13, total 25 -> 16; root
95 -> 93 with **zero downgrades** in either lockfile.

Verified by `npx next build` (exit 0), `npx tsc --noEmit` (exit 0) and
`npm run test:deploy-guards` (pass) on the final lockfile — not by the audit count.
Both locks are lockfile-only changes: the declared ranges already permitted every
version above, so `package.json` is untouched.

## Do not run `npm audit fix` at the repo root

Measured on 2026-11-23: it took the root from 95 to 89 by **downgrading the entire
wallet stack** — `wagmi` 2.19.5 -> 2.15.0, `@wagmi/connectors` 6.2.0 -> 5.7.13,
`@wagmi/core` 2.22.1 -> 2.17.0, `@coinbase/wallet-sdk` 4.3.6 -> 4.3.0,
`@uniswap/v3-sdk` 3.31.3 -> 3.29.1, `@metamask/sdk*` 0.33.1 -> 0.32.0 (12 downgrades,
66 packages removed, 152 added). That is the audit's "fix" for advisories whose
vulnerable range covers everything at or above the patched version — the fix is a
version *below* the declared range. The churn was reverted; the surgical update above
replaced it. Only 4 more advisories were "cleared" by the downgrade route, none of
them on the request path.

## Accepted residual — no upstream fix exists

- **`utilia-solana-agent`** — advisory range `*`. No patched version published. This
  single package pins the vulnerable branch and is the reason for the next five entries.
- **`@x402/svm`, `@x402/mcp`** — pinned at 2.19.0 by `utilia-solana-agent` (nested, not
  hoisted), so they keep `@x402/core` 2.19.0 even though the hoisted family is 2.32.0.
- **`@modelcontextprotocol/sdk`** — `<=1.31.0` via the same package: OAuth client
  sending credentials to a server-chosen authorization endpoint, bearer auth accepting
  another service's tokens, unbounded request bodies.
- **`ip-address`** — `fix=yes` but the only copy is nested
  (`utilia-solana-agent` -> `@modelcontextprotocol/sdk` -> `express-rate-limit` ->
  `ip-address@10.2.0`), so `npm update` cannot move it.
- **`@hono/node-server`** — via `utilia-solana-agent`.
- **`@coinbase/cdp-sdk`** — advisory range `>=1.8.0`; no patched release exists.

## Accepted residual — the audit's only "fix" is a DOWNGRADE

- **`@reown/appkit*` + `@walletconnect/*` + `@wagmi/connectors`** — the wallet stack.
  `npm audit` offers `@walletconnect/ethereum-provider` "2.19.4" as the fix for
  something installed at 2.21.1, i.e. a version *below* the declared range. An artifact
  of overlapping advisory ranges, not a remediation. Do not apply it.
- **nested `zod` 3.x under `@reown/appkit-wallet`** — needs a zod v3 -> v4 migration in
  the wallet stack, a real upgrade project, not a bump.

## Accepted residual — transitive only

- **`proxy-addr`** (critical, root) — IP spoofing via IPv4-mapped IPv6 trust subnet. The
  repo's **runtime copy is patched**: the app's own `express@5.3.0` resolves
  `proxy-addr@2.0.8`, and the production `devio-x402-server` copy is now 2.0.8 as well.
  The root advisory stays open only because of the **nested 2.0.7 inside
  `utilia-solana-agent`** (-> `@modelcontextprotocol/sdk` -> `express@5.2.1`), which is
  not on the deployed app's request path. Two remediations were tried and **both fail** —
  record them so nobody re-runs them:
  - a `package.json` `overrides` entry (`"proxy-addr": "^2.0.8"`) changes nothing: npm
    reports "up to date" and leaves the bundled nested install at 2.0.7. The override was
    **removed** rather than left in place as a false guarantee.
  - `npm dedupe` hoists nothing for the same reason and reshuffles **72 unrelated
    packages** while leaving 2.0.7 in place. Do not run it for this.
- **`tar`** (critical) — reachable only through the `vercel` CLI devDependency; its sole
  fix is a **major** `vercel` bump.
- **~30 high/critical in the `vercel` devDependency tree** (`@vercel/*`) — dev tooling,
  never shipped to the deployed app. Same for `@fastify/busboy`, `ajv`, `minimatch`,
  `path-to-regexp`, `js-yaml`, `smol-toml`, `undici`, `fast-uri` at the root: their only
  offered fix is that same major `vercel` bump.

## `devio-x402-server` residual (13 high, 0 critical)

- Nested inside **`@coinbase/cdp-sdk`** (fix = major `@coinbase/cdp-sdk` bump to 1.x):
  `axios`, `follow-redirects`, `abitype`, plus `zod` via `abitype`.
- Nested inside **`prisma`** (fix = major `prisma` 6 -> 7.10.1): `@prisma/config`,
  `deepmerge-ts`, `effect`.
- `ajv`, `fast-uri`, `postcss`, `vite` — `fix=yes` but the flagged nodes are nested
  copies their parents pin, so a root-level update does not move them.

Both majors (Prisma 7, `@coinbase/cdp-sdk` 1.x) are real migrations on the paid payment
path, not triage bumps.

## `devio-contracts` (29 total, 17 high, 0 critical) — dev toolchain

`hardhat` 3 and its `@nomicfoundation/*` plugin family, mostly `fix=NONE`. This is a
local compile/deploy toolchain: it is not in the container image and not reachable from
the app's request path. Left as-is deliberately.
