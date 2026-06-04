# DEVIO Build Phase Autopilot

> Operator docs for running larger low-risk build phases with Cody's greenlight while preserving live-safety, runtime-data hygiene, and reviewable PR receipts.

## Purpose

The Build Phase Autopilot turns Cody's greenlight into a repeatable operating model:

- DEVIO may self-drive **low-risk source, test, docs, and package work**.
- DEVIO must escalate before **live writes, admin/private operations, destructive actions, wallet/signing, deploy controls, or runtime-data staging**.
- Every phase has named gates, staged security checks, and explicit runtime-data exclusions before merge.

The executable source of truth lives in:

- `app/lib/build-phase-autopilot.ts`
- `scripts/build-phase-autopilot.ts`
- `scripts/test-build-phase-autopilot-contract.ts`

## Commands

Preview the current phase plan as Markdown:

```bash
npm run build-phase:autopilot
```

Preview the current phase summary as JSON:

```bash
npm run build-phase:autopilot -- --json
```

Run the autopilot contract:

```bash
npm run test:build-phase-autopilot
```

Run the staged security scan:

```bash
npm run security:staged
```

Run the extended quality contract that keeps these commands wired:

```bash
npm run test:extended-quality-gates
```

## Current phase lanes

### 1. Metrics feedback loop

- **ID:** `metrics-feedback-loop`
- **Autonomy:** `self_drive`
- **Lane:** `social-framework`
- **Goal:** sync read-only social metrics into performance memory and A/B learning without treating stale persisted metrics as fresh signal.
- **Default next action:** DEVIO can implement source/test/package/docs changes and run all blocking gates.

### 2. Central action coordinator + ledger

- **ID:** `action-coordinator-ledger`
- **Autonomy:** `review_first`
- **Lane:** `social-framework`
- **Goal:** route social actions through one advisory coordinator that dedupes intents, enforces per-lane budgets, and writes reviewable receipts before any live write path can be enabled.
- **Default next action:** design/source work is allowed, but execution that approaches live writes or admin control waits for review.

### 3. Human approval/control surface

- **ID:** `human-approval-surface`
- **Autonomy:** `review_first`
- **Lane:** `social-framework`
- **Goal:** upgrade wallet-gated review surfaces so proposed replies/posts/actions have clear approve/reject/regenerate receipts and exact final-text checks.
- **Default next action:** source/test/docs work is allowed; live posting or admin operations require escalation.

### 4. Public proof refresh

- **ID:** `public-proof-refresh`
- **Autonomy:** `self_drive`
- **Lane:** `website-proof`
- **Goal:** keep D0xedDev.com public proof surfaces aligned with the latest safe-autonomy lanes using aggregate-only, deterministic cards.
- **Default next action:** DEVIO can implement deterministic public proof copy/API/page work and run browser/build gates.

## Safety boundary

Self-drive is allowed for:

- deterministic source changes
- contract tests
- docs
- package script wiring
- read-only diagnostics
- staged security scans
- PR creation/check polling

Escalate before execution when any phase touches:

- live social posting, replying, quoting, reposting, media upload, or live-write APIs
- private admin records, secrets, wallets, signing configuration, deploy restarts, production runtime controls, or destructive git history
- runtime data files such as `skills/social-engine/data/*.json`, `logs/**`, generated media receipts, or `.tmp/**`

When escalation is required, Cody's explicit phrase is:

```text
APPROVE EXECUTION
```

## Runtime-data hygiene

Never stage runtime receipts or mutable live state. The canonical proof command is:

```bash
git diff --cached --name-only -- skills/social-engine/data logs .tmp
```

Expected result for a source/docs PR: no output.

If runtime files are dirty in the working tree, leave them unstaged and report them separately.

## PR checklist

Before opening or updating a PR:

1. Run the relevant phase contract(s).
2. Run `npm run typecheck:quality` when TypeScript or script contracts changed.
3. Run `npm run lint:scripts` when scripts changed.
4. Run `npm run security:staged` and require `0 findings`.
5. Prove runtime data is not staged.
6. Stage only source/test/docs/package files; never use `git add .`.
7. Push branch, open/update PR, and poll checks before reporting ready status.

## Keeping docs in sync

Any future change to phase IDs, autonomy levels, escalation rules, or gate commands should update both:

- `app/lib/build-phase-autopilot.ts`
- `docs/operations/build-phase-autopilot.md`

The docs contract test should fail if the operator docs stop naming the required commands or the `APPROVE EXECUTION` boundary.
