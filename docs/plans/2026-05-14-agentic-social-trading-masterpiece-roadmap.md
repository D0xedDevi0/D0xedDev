# Agentic Social Trading Masterpiece Roadmap

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** Turn D0xedDev into a visibly alive Base-native agent command center: social signal, trading intelligence, x402 monetization, and self-improving content loops.

**Architecture:** Keep the public website as the trust surface and cockpit. Feed it from typed Next.js API routes backed by the social engine, trading engine, x402 server, and safe public receipts. Treat automation as dry-run-first until readiness checks are green and admin approval gates are satisfied.

**Tech Stack:** Next.js App Router, React, Tailwind, framer-motion, TypeScript, existing social-engine scripts, existing trading/x402 APIs, Base L2, wallet-gated admin controls.

---

## North Star

**Code. Culture. Base.**

The site should not feel like a static token page. It should feel like Devio is awake:

- watching public social signal,
- replying through guardrails,
- scoring Base market opportunities,
- filtering scams/noise,
- selling premium agent intel through x402,
- and showing receipts without exposing secrets.

## Design Direction

Use the current logo and blue identity as the anchor. Blend:

- **Coinbase trust:** Base blue, clean financial CTA language, pill buttons, high confidence.
- **Linear precision:** dark panels, quiet borders, data-first cockpit hierarchy.
- **VoltAgent energy:** terminal blocks, command-center language, agent workflow visuals.

Keep the site dark, sharp, and blue. Avoid generic AI gradients or random neon colors. Base blue is the chromatic authority.

## Phase 0 — Shipped / Current Landing Facelift

**Status:** Source updated in `app/page.tsx`.

**What changed:**

- Reframed homepage as **The Base Agent Command Center**.
- Added interactive command terminal tabs: status, social, trading, intel.
- Added live stat strip using existing API routes:
  - `/api/token/stats`
  - `/api/social/status`
  - `/api/social/feed`
  - `/api/trading/stats`
- Added Devio identity card with main logo + character image.
- Added latest social receipt and public feed preview.
- Replaced generic feature cards with agentic/social-trading/x402/scam-filter positioning.
- Kept primary CTAs to cockpit, social pulse, and token page.

**Verification run:**

- `npx prettier --check app/page.tsx` ✅
- `npx tsc --noEmit --pretty false` ✅
- `npm run build` blocked by existing filesystem permissions on `.env` and `.next/build/package.json` owned by root, not by this page change.

## Phase 1 — Public Cockpit Data Contract

**Objective:** Make homepage and cockpit data reliable, typed, and boring.

**Files:**

- Modify: `app/api/social/status/route.ts`
- Modify: `app/api/social/feed/route.ts`
- Modify: `app/api/trading/stats/route.ts`
- Modify: `app/page.tsx`
- Create: `app/lib/public-status.ts`

**Tasks:**

1. Extract shared response types into `app/lib/public-status.ts`.
2. Normalize API responses so missing upstream services return `{ status: "degraded", ...fallback }` instead of shape drift.
3. Add a public-safe `updatedAt` field to every cockpit API response.
4. Update homepage components to show degraded/syncing states explicitly.
5. Verify with `npx tsc --noEmit --pretty false`.

**Acceptance:** Homepage never breaks if social/trading/x402 upstream is unavailable.

## Phase 2 — Social Engine Live-Readiness Delta

**Objective:** Move from dry-run confidence to controlled live-readiness.

**Files:**

- Inspect: `skills/social-engine/scripts/content-generator.ts`
- Inspect: `skills/social-engine/scripts/social-runtime.ts`
- Inspect: `skills/social-engine/package.json`
- Modify/create docs under `docs/social/`

**Tasks:**

1. Run dry-run boot diagnostics and capture pass/fail without secrets.
2. Verify Twitter/X dependency integrity with package manager health checks.
3. Confirm env aliasing supports both `X_*` and `TWITTER_*` names.
4. Confirm deterministic dry-run fallback works when paid LLM providers are unavailable.
5. Add a one-page live-readiness delta report with blockers, green checks, and launch gate.
6. Do not enable live posting without explicit admin approval.

**Acceptance:** Clear green/yellow/red readiness report exists and dry-run continues to pass.

## Phase 3 — Admin Social Reply Cockpit

**Objective:** Give Cody/Scott a wallet-gated cockpit to approve, reject, or tune replies before automation escalates.

**Files:**

- Modify: `app/admin/social/page.tsx`
- Modify/create: `app/api/admin/social/*`
- Possibly create: `skills/social-engine/data/reply-queue.json`

**Tasks:**

1. Add queue panels: mention, proposed reply, risk flags, style tag, confidence.
2. Add actions: approve, reject, regenerate, mark unsafe.
3. Store actions as receipts for later prompt tuning.
4. Keep public page showing only aggregate safe metrics.
5. Verify wallet-gated routes reject unauthenticated calls.

**Acceptance:** Human-in-the-loop reply flow is usable before full auto-reply.

## Phase 4 — Social Trading Masterpiece

**Objective:** Make trading feel powerful without unsafe execution.

**Files:**

- Modify: `app/trading/page.tsx`
- Modify: `app/api/trading/stats/route.ts`
- Create: `app/api/trading/signals/route.ts`
- Create: `app/components/trading/*` as needed

**Tasks:**

1. Add signal cards: pair, thesis, risk score, liquidity, age, contract flags.
2. Add safety rail panel: max loss, slippage, kill-switch, paper/live mode.
3. Add performance panel: paper PnL, win rate, invalidated signals, lessons.
4. Add x402 premium tease for deeper signal intel.
5. Keep live execution disabled until audited guardrails are verified.

**Acceptance:** Public users see credible signal intelligence; admins see operational controls.

## Phase 5 — Self-Improvement Loop

**Objective:** Convert receipts into better content and better trading filters.

**Files:**

- Modify: `skills/social-engine/scripts/social-strategy.ts`
- Modify/create: `skills/social-engine/scripts/learning-loop.ts`
- Create docs: `docs/ML_RETRAINING.md` update or linked addendum

**Tasks:**

1. Aggregate post performance by topic, style, time, and hook pattern.
2. Create weekly prompt recommendations from engagement receipts.
3. Track reply outcomes separately from scheduled posts.
4. Add trade-signal postmortem categories: good thesis, bad timing, scam flag missed, liquidity trap.
5. Surface top lessons on admin page only.

**Acceptance:** Devio gets better from receipts, not vibes.

## Phase 6 — Monetization & Partner Lane

**Objective:** Tie social attention and trading intelligence into safe x402 revenue.

**Files:**

- Modify: `app/intel/page.tsx`
- Modify: `app/api/*` paid/free route docs
- Modify: `app/sponsors/page.tsx`

**Tasks:**

1. Clearly separate free public intel from paid premium endpoints.
2. Add x402 endpoint catalog with price, description, and risk disclaimer.
3. Add sponsor application review states: submitted, screening, rejected, approved.
4. Add scam/risk criteria publicly so legit builders trust the lane.
5. Avoid paid endorsement language; use screened access and transparent disclaimers.

**Acceptance:** Revenue path is clear without compromising trust.

## LLM Stack Recommendation

Recommended stack for this repo and Devio ops:

1. **Primary cloud:** GitHub Copilot where available for coding/chat-assisted implementation. It is excellent for repo work and avoids burning limited OpenRouter/Grok/OpenAI free-tier quotas.
2. **Local baseline:** Ollama for cheap/private routine generation, drafts, classifiers, dry-run fallbacks, and low-risk local agents.
3. **Premium burst:** OpenRouter/Grok/OpenAI only for tasks requiring stronger reasoning, fresh model quality, or public-facing final copy.
4. **Fallback behavior:** Every automation path should have a deterministic dry-run fallback so missing/limited LLM keys never block boot.

Implementation note: treat Copilot as a coding/repo assistant, not necessarily as the autonomous runtime LLM unless the environment exposes a stable API/CLI path for noninteractive calls. Use Ollama for runtime-local inference if host resources are sufficient.

## Immediate Next Implementation

1. Fix or work around build permissions:
   - `.env` is `root:root 600` and unreadable by current user.
   - `.next/build/package.json` is root-owned and blocks `next build` cleanup.
2. Run full `npm run build` after permissions are fixed.
3. Boot local Next server and inspect homepage visually.
4. Implement Phase 1 public cockpit data contract.
5. Run Phase 2 live-readiness delta before any live social mode.

## Verification Commands

```bash
npx prettier --check app/page.tsx
npx tsc --noEmit --pretty false
npm run build
```

If build fails with EACCES, resolve file ownership before changing source code.
