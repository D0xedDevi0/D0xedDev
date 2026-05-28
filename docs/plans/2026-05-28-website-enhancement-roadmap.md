# D0xedDev Website Enhancement Roadmap

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task after the loader PR lands or a clean follow-up branch is cut from updated `main`.

**Goal:** Convert Cody's new website ideas into a phased, testable D0xedDev command-center upgrade path without stuffing every feature into the loader PR.

**Architecture:** Keep the current Next.js/App Router stack and existing D0xedDev primitives. Ship in small PRs: first hero/responsive polish, then premium/wallet shell, then near-real-time receipts, then culture/story/utility surfaces. Public pages must degrade safely when data is missing and must never expose admin-only automation/runtime details.

**Tech Stack:** Next.js 16, React, TypeScript, Tailwind/global CSS, Framer Motion, existing public API routes, future wagmi/RainbowKit wallet layer, x402 demo flow.

---

## Phase 0 — Current PR scope: loader-only polish

**Objective:** Finish PR #444 as the cinematic entry upgrade, not the whole website refresh.

**Files:**

- Modify: `app/components/Preloader.tsx`
- Modify: `app/globals.css`
- Modify: `scripts/test-website-visual-polish-contract.ts`

**Acceptance criteria:**

- DEVIO logo stays centered.
- Pixels radiate larger and wider without covering logo/copy.
- Black-void vintage boot remains skip-able, responsive, and reduced-motion safe.
- Runtime social data files are never staged.

**Verification:**

```bash
npm run test:website-visual-polish
npx tsc --noEmit --pretty false
npm run test:admin-dashboard-ux
npm run lint -- --quiet
git diff --check
npm run build
```

---

## Phase 1 — Hero refresh and mobile-first command cards

**Objective:** Replace the current hero copy/CTA hierarchy with a clearer D0xedDev value proposition and make first-screen dashboard cards stack cleanly on mobile.

**Files:**

- Modify: `app/page.tsx`
- Modify: `app/globals.css`
- Likely inspect/modify: `app/components/DevioPrimitives.tsx`, `app/components/FeatureCard.tsx`
- Test: `scripts/test-website-visual-polish-contract.ts`

**Copy target:**

- Headline: `The Based AI Agent Command Center on Base`
- Sub: `Social signal. Scam filters. x402 intel. Agent coordination. Receipts, not promises.`
- CTAs:
  - `Explore Free Endpoints` → `/api`
  - `Register Agent` → `/agents/register`
  - `Get Premium Intel` → `/intel`

**Design notes:**

- Use Coinbase/Base trust + Linear precision + VoltAgent terminal energy.
- Keep the real DEVIO logo/character visible.
- Avoid generic AI rainbow gradients.
- Mobile-first: cards stack to one column, then 2-col, then wide desktop dashboard.
- Add subtle hover lift only on pointer devices.
- Add animated status dots and loading skeletons for data cards.
- Respect `prefers-reduced-motion`.

**Contract tests to add:**

- Assert new headline/sub/CTA text exists.
- Assert old hero CTAs (`OPEN COCKPIT`, `BUY $DEVIO`) are no longer primary hero CTAs.
- Assert mobile-first grid classes or CSS exist for hero dashboard cards.
- Assert status-dot/skeleton/hover-lift class hooks exist.

**Verification:**

```bash
npm run test:website-visual-polish
npx tsc --noEmit --pretty false
npm run lint -- --quiet
npm run build
```

Then browser QA at desktop and mobile viewport.

---

## Phase 2 — Consistent logo treatment across product pages

**Objective:** Make logo treatment feel unified across home, `/trading`, `/api`, and `/sponsors`.

**Files:**

- Inspect: `app/components/NavBar.tsx`
- Modify/shared component: likely create or extend `app/components/DevioLogoMark.tsx`
- Modify: `app/page.tsx`, `app/trading/page.tsx`, `app/api/page.tsx`, `app/sponsors/page.tsx`
- Test: add/extend visual polish contract

**Acceptance criteria:**

- Same LOGO_URL, sizing rules, alt text style, glow posture, and responsive behavior.
- No duplicate ad-hoc logo wrappers per page unless intentionally overridden.
- Admin pages stay practical and preloader-free.

---

## Phase 3 — Wallet Connect + premium unlock shell

**Objective:** Add a safe wallet-connect layer for locked premium data and signed task handoffs.

**Files:**

- Add dependencies only after checking package policy: `wagmi`, `viem`, `@rainbow-me/rainbowkit`
- Add: `app/providers/WalletProvider.tsx` or equivalent
- Modify: `app/layout.tsx`
- Add components: `app/components/wallet/ConnectWalletButton.tsx`, `PremiumGate.tsx`, `SignTaskHandoff.tsx`
- Modify: `/trading`, `/intel`, `/api` surfaces

**Safety gates:**

- Read-only wallet connect first.
- No real fund movement in v1.
- Demo x402 payment button must be clearly testnet/demo until production rails are verified.
- Premium data placeholders must not leak locked fields in HTML/JSON.

**UX target:**

- Locked panels show preview rows/skeletons.
- After connect: show wallet-scoped unlock state.
- Demo CTA: `Pay 0.01 USDC → unlock` as testnet/sandbox unless explicitly approved for mainnet.
- Sign message for task handoff / agent action intent.

---

## Phase 4 — Live / near-real-time surfaces

**Objective:** Make social receipts and trading signals feel alive without overbuilding infra.

**Approach:**

- Start with polling via existing public API routes.
- Add `updatedAt` freshness and degraded-state UI.
- Consider lightweight WebSocket/SSE only after polling UX is proven.

**Files:**

- Existing routes: `/api/social/status`, `/api/social/feed`, trading public signal APIs
- Client hooks: create `app/hooks/usePollingResource.ts` if absent
- Pages: `app/page.tsx`, `app/social/page.tsx`, `app/trading/page.tsx`

**Acceptance criteria:**

- No page crashes if APIs fail.
- Skeleton → loaded → stale/degraded states are visible.
- Public-safe receipts only.

---

## Phase 5 — Story, culture, receipts, and utility sections/pages

**Objective:** Add grounded hype and proof surfaces around Cody / D0xed Dev, culture, $DEVIO utility, and recent upgrades.

**Sections/pages:**

1. **About / Builder story**
   - Cody / D0xed Dev story + vision.
   - Hype but grounded; no private admin/security details.
2. **Receipts / Proof archive**
   - Public social posts.
   - Trading outcomes when safe and verified.
   - Link to public receipts and GitHub upgrades.
3. **Culture / Anthems**
   - Embed or link `Base Mode`, `Panopticon Flow`, and future tracks.
   - Culture matters, but keep page performance sane.
4. **$DEVIO utility**
   - What holding/using gets in the agent economy.
   - Separate live utility from roadmap/future claims.
5. **Recent Upgrades / Changelog**
   - Pull from GitHub releases/merged PRs or maintain a small manual JSON/MD source.
6. **Optional Yucky Ducks tie-in**
   - Use only if it fits the misfit-agent / chaotic-kindness narrative.
   - Keep it tasteful and clearly connected to D0xedDev culture.

**Potential files:**

- `app/about/page.tsx`
- `app/receipts/page.tsx`
- `app/culture/page.tsx`
- `app/changelog/page.tsx`
- `app/token/page.tsx` additions
- `data/changelog.json` or `docs/changelog/*.md`

---

## PR strategy

1. **PR A:** loader polish (current PR #444).
2. **PR B:** hero copy + responsive command-card polish.
3. **PR C:** consistent logo treatment across home/trading/api/sponsors.
4. **PR D:** wallet connect + locked premium shell, read-only first.
5. **PR E:** polling/live receipts hooks.
6. **PR F:** story/culture/receipts/changelog pages.

Do not combine wallet/payment changes with visual-only PRs. Do not ship real payment or wallet side effects without explicit approval.
