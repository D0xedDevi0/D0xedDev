# Dependency security residual (recorded 2026-11-22)

State after the x402/axios lockfile refresh and the next/@sentry bump.
`npm audit`: **2 critical, 57 high, 19 moderate, 17 low (95 total)**, down from
4 critical / 62 high / 102 total. Everything below is *deliberately* left open;
none of it is pending work that was forgotten.

## Fixed in this pass

| Package | From -> To | Why |
|---|---|---|
| `next` | 16.3.5 -> 16.4.6 | critical in vulnerable range ending 16.4.4 (`next/og` ImageResponse RCE - unused in this app, still bumped) |
| `@sentry/nextjs` | 10.57 -> 10.78 | critical middleware tunnel bypass, vulnerable range ended 10.76.1 |
| `@x402/core`, `evm`, `express`, `extensions` | 2.3.1/2.19.0 -> 2.32.0 | flagged only as *carriers* of vulnerable `zod`; 2.32.0 depends on `zod ^4.6.6` |
| `axios` | 1.19.0 -> 1.21.1 | SSRF / header-injection / ReDoS advisories, all `<1.20.0` |
| `express` | 5.2.1 -> 5.3.0 | `@x402/express@2.32.0` requires `^4.22.3 \|\| ^5.3.0`; the pinned 5.2.1 did not satisfy it (`npm ls express` reported it **invalid**). Also hoists the runtime `proxy-addr` 2.0.7 -> 2.0.8 |

Verified by `npx next build` (exit 0) and the full 69-test suite (69/69), not by
the audit tool.

## Accepted residual - no upstream fix exists

- **`utilia-solana-agent`** - advisory range `*`. No patched version published.
  This single package pins the vulnerable branch and is the reason for the next
  three entries.
- **`@x402/svm`, `@x402/mcp`** - pinned at 2.19.0 by `utilia-solana-agent`
  (nested, not hoisted), so they keep `@x402/core` 2.19.0 even though the
  hoisted family is now 2.32.0.
- **`@modelcontextprotocol/sdk`** - `<=1.31.0` via the same package: OAuth
  client sending credentials to a server-chosen authorization endpoint, bearer
  auth accepting another service's tokens, unbounded request bodies.
- **`@hono/node-server`** - via `utilia-solana-agent`.
- **`@coinbase/cdp-sdk`** - advisory range `>=1.8.0`; no patched release exists.

## Accepted residual - the audit's only "fix" is a DOWNGRADE

- **`@reown/appkit*` + `@walletconnect/*` + `@wagmi/connectors`** - the wallet
  stack. `npm audit` offers `@walletconnect/ethereum-provider` "2.19.4" as the
  fix for something installed at 2.21.1, i.e. a version *below* the declared
  range. That is an artifact of overlapping advisory ranges, not a remediation.
  Do not apply it.
- **nested `zod` 3.x under `@reown/appkit-wallet`** - needs a zod v3 -> v4
  migration in the wallet stack, a real upgrade project, not a bump.

## Accepted residual - transitive only

- **`proxy-addr`** (critical) - IP spoofing via IPv4-mapped IPv6 trust subnet. The
  **runtime copy is patched**: the app's own `express@5.3.0` resolves `proxy-addr`
  **2.0.8**. The advisory stays open only because of the **nested 2.0.7 inside
  `utilia-solana-agent`** (-> `@modelcontextprotocol/sdk` -> `express@5.2.1`), which is not
  on the deployed app's request path. Two remediations were tried and **both fail** -
  record them so nobody re-runs them:
  - a `package.json` `overrides` entry (`"proxy-addr": "^2.0.8"`) changes nothing: npm
    reports "up to date" and leaves the bundled nested install at 2.0.7. The override was
    **removed** rather than left in place as a false guarantee.
  - `npm dedupe` hoists nothing for the same reason and reshuffles **72 unrelated
    packages** while leaving 2.0.7 in place. Do not run it for this.
- **`tar`** (critical) - reachable only through the `vercel` CLI devDependency;
  its sole fix is a **major** `vercel` bump.
- **~30 high/critical in the `vercel` devDependency tree** (`@vercel/*`) - dev
  tooling, never shipped to the deployed app.
