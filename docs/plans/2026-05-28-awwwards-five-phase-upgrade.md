# D0xedDev Awwwards-Level Five-Phase Upgrade Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** Elevate d0xeddev.com from a strong Web3 command-center dashboard into a cinematic, award-level, Base-native AI agent experience without sacrificing performance, safety, accessibility, or live social-engine reliability.

**Architecture:** Preserve the existing functional cockpit and public-safe product routes, but add a progressive cinematic presentation layer on top of the homepage and public marketing surfaces. Phase 1 stays CSS/React/Framer-first; WebGL/R3F is introduced later as progressive enhancement with fallbacks, performance gates, and reduced-motion support.

**Tech Stack:** Next.js App Router, React, TypeScript, CSS modules/global semantic classes, Framer Motion already in repo, future optional Lenis + GSAP + React Three Fiber/Three.js only after native visual system lands cleanly.

---

## Non-Negotiable Constraints

- Keep Base blue `#0000FF` as the authority accent.
- Do not clone Awwwards/Active Theory/Lusion/Noomo work; translate principles into original DEVIO-native visuals.
- Preserve D0xedDev mythology: Based AI Agent Command Center on Base, social signal, scam filters, x402 intel, agent coordination, receipts.
- No live social posting changes in website PRs.
- Never commit runtime files under `skills/social-engine/data/`.
- Admin and utility routes must stay preloader-free and readable.
- Motion must respect `prefers-reduced-motion`.
- Heavy effects must be progressive, lazy-loaded, homepage-only unless explicitly approved.
- Mobile-first. Desktop spectacle cannot break mobile comprehension.
- Use source contracts first, then browser smoke on built app.

---

## Five-Phase Roadmap

### Phase 1 — Awwwards Visual System v1

**Goal:** Upgrade the visual language without WebGL risk.

**Build:**

- Shared `CinematicSection` component for section rhythm, reveal hooks, and depth layers.
- Shared `CommandBentoCard` component for deep glass bento cards.
- Global cinematic surface tokens: noise overlay, dark glass, hairline borders, Base-blue/cyan glows, premium spacing.
- Refined homepage section rhythm around hero and command lanes.
- Typography rules: sans for narrative/headlines, mono only for data/status/commands.
- Reduced-motion coverage.

**Acceptance:**

- Homepage feels less like a flat dashboard and more like a high-end sci-fi command surface.
- No new dependencies required.
- No WebGL/canvas.
- Contracts and browser QA pass.

### Phase 2 — Cinematic Homepage Scroll Story

**Goal:** Convert homepage from static sections into a guided story.

**Narrative beats:**

1. DEVIO wakes up.
2. Neural command core comes online.
3. Social signal streams in.
4. Scam filters defend the user.
5. x402 intel unlocks.
6. Agent coordination graph forms.
7. Receipts/proof archive validates claims.
8. Builder story and $DEVIO utility close the loop.

**Build:**

- Scroll sections with staggered reveal hooks.
- Signal lane storytelling component.
- Receipt rail section.
- Builder/culture section.
- $DEVIO utility section skeleton.
- Optional Lenis only after native scroll rhythm is proven.

**Acceptance:**

- User experiences a story, not a stack of cards.
- Critical CTAs remain above fold and accessible.
- Reduced-motion users get static readable sections.

### Phase 3 — DEVIO Neural Core WebGL Prototype

**Goal:** Add a real Awwwards-grade “alive agent” visual as progressive enhancement.

**Build:**

- `DevioNeuralCore` component lazy-loaded only on homepage.
- R3F/Three particle lattice or custom canvas/WebGL scene.
- Mouse-reactive neural nodes/filaments.
- Orbit labels: `8453`, `x402`, `SOCIAL`, `RISK`, `SYNC`, `AGENT`, `RECEIPT`.
- SVG/CSS fallback for reduced motion, low-power, and no-WebGL environments.
- Performance budget and teardown cleanup.

**Acceptance:**

- Site still works with JS/WebGL disabled/failing.
- No admin route impact.
- Mobile gets lightweight fallback unless performance is proven.

### Phase 4 — Premium Interaction System

**Goal:** Make every hover, click, and transition feel intentional.

**Build:**

- Desktop-only custom cursor ring.
- Magnetic CTA behavior for primary buttons.
- Bento card hover physics: gradient shift, icon/mark lift, text micro-translation.
- Route/section transition polish.
- Scroll progress/signal rail.
- Optional GSAP only where Framer/CSS cannot meet quality.

**Acceptance:**

- Interactions feel premium but never fight usability.
- Touch devices and reduced-motion remain clean.
- Controls keep 44px+ targets and visible focus states.

### Phase 5 — Proof, Utility, and Culture Depth

**Goal:** Ensure the award-level visuals are backed by real substance.

**Build:**

- Public-safe receipt archive section.
- Live social/trading/x402 status modules with safe fallbacks.
- $DEVIO utility explainers.
- Builder lane / Cody + D0xedDev story.
- Anthem/media strip where it strengthens culture.
- Changelog/proof-of-work timeline.

**Acceptance:**

- The site answers: what DEVIO is doing, what users can safely do next, what proof supports claims, what Base-native system is connected, and what risk controls protect users.

---

## Phase 1 Implementation Tasks

### Task 1: Add the Phase 1 visual-system contract

**Objective:** Lock the Awwwards Visual System v1 requirements before implementation.

**Files:**

- Create: `scripts/test-awwwards-visual-system-contract.ts`
- Modify: `package.json`

**Step 1: Write failing contract**

Assert:

- `app/components/CinematicSection.tsx` exists and default-exports `CinematicSection`.
- `app/components/CommandBentoCard.tsx` exists and default-exports `CommandBentoCard`.
- Both expose stable `data-cinematic-section` / `data-command-bento-card` hooks.
- Both use semantic accessible markup and preserve focus/readability.
- `app/page.tsx` imports and uses both components.
- `app/globals.css` includes `.cinematic-section`, `.command-bento-card`, `.cinematic-noise`, `.cinematic-depth-orb`.
- Reduced motion covers those classes.
- No WebGL/canvas/three usage in Phase 1 components.

**Step 2: Verify RED**

Run:

```bash
npm run test:awwwards-visual-system
```

Expected: FAIL because the script/package entry/components are missing.

### Task 2: Implement `CinematicSection`

**Objective:** Create a reusable section wrapper for premium rhythm and depth.

**Files:**

- Create: `app/components/CinematicSection.tsx`

**Requirements:**

- `data-cinematic-section` hook.
- Props: `eyebrow`, `title`, `subtitle`, `children`, `className`, `tone`.
- Decorative depth layers must be `aria-hidden="true"`.
- No WebGL/canvas.
- Works as plain server component unless Framer is needed later.

**Verify:**

```bash
npm run test:awwwards-visual-system
```

Expected: still FAIL until all pieces are wired.

### Task 3: Implement `CommandBentoCard`

**Objective:** Create the shared deep-glass bento card primitive.

**Files:**

- Create: `app/components/CommandBentoCard.tsx`

**Requirements:**

- `data-command-bento-card` hook.
- Props: `label`, `title`, `description`, `metric`, `status`, `children`, `href`, `className`.
- If `href` exists, render an accessible link with visible focus.
- Include a small mono status/metric lane.
- No fake data; caller supplies copy.

**Verify:**

```bash
npm run test:awwwards-visual-system
```

Expected: still FAIL until CSS/page wiring exists.

### Task 4: Add cinematic CSS tokens/classes

**Objective:** Add native CSS visual system foundations.

**Files:**

- Modify: `app/globals.css`

**Requirements:**

- `.cinematic-section`
- `.cinematic-section__frame`
- `.cinematic-noise`
- `.cinematic-depth-orb`
- `.command-bento-card`
- `.command-bento-card__status`
- `.command-bento-card__metric`
- Hover effects only under `@media (hover: hover)`.
- Reduced motion overrides for section/card/orb/noise effects.
- Dark glass, subtle noise, Base-blue/cyan border/glow, disciplined typography.

**Verify:**

```bash
npm run test:awwwards-visual-system
```

Expected: still FAIL until homepage wiring exists.

### Task 5: Wire Phase 1 into homepage

**Objective:** Upgrade homepage structure with the new components while preserving current copy and CTAs.

**Files:**

- Modify: `app/page.tsx`

**Requirements:**

- Import `CinematicSection` and `CommandBentoCard`.
- Replace or augment the command grid with deep bento cards.
- Preserve headline: `The Based AI Agent Command Center on Base`.
- Preserve subcopy: `Social signal. Scam filters. x402 intel. Agent coordination. Receipts, not promises.`
- Preserve CTAs: Explore Free Endpoints, Register Agent, Get Premium Intel.
- Keep current live/public-safe data paths untouched.

**Verify GREEN:**

```bash
npm run test:awwwards-visual-system
```

Expected: PASS.

### Task 6: Full verification and browser smoke

**Objective:** Prove Phase 1 is production-safe.

**Run:**

```bash
npx prettier --write app/components/CinematicSection.tsx app/components/CommandBentoCard.tsx app/page.tsx app/globals.css package.json scripts/test-awwwards-visual-system-contract.ts
npm run test:awwwards-visual-system
npm run test:consistent-logo-treatment
npm run test:website-visual-polish
npm run test:homepage-hero-aura
npx tsc --noEmit --pretty false
npm run test:admin-dashboard-ux
npm run lint -- --quiet
git diff --check
npm run build
```

Then start the built app on a non-default port and browser-check:

- `/` returns 200.
- No console errors.
- `data-cinematic-section` and `data-command-bento-card` exist.
- Primary CTAs are present, visible, and not clipped.
- Body width does not overflow viewport.
- Visual screenshot confirms premium bento/depth upgrade.

### Task 7: Commit/push without runtime data

**Objective:** Ship a clean PR update or branch.

**Commands:**

```bash
git status --short
git add app/components/CinematicSection.tsx app/components/CommandBentoCard.tsx app/page.tsx app/globals.css package.json scripts/test-awwwards-visual-system-contract.ts docs/plans/2026-05-28-awwwards-five-phase-upgrade.md
git diff --cached --name-only -- skills/social-engine/data
git diff --cached --check
git commit -m "feat: add Awwwards visual system foundation"
git push
```

Expected:

- Runtime files under `skills/social-engine/data/` remain unstaged.
- PR status becomes pending/green after CI.

---

## Design Direction Locked

The north star is **living intelligence, not dashboard density**:

- Less terminal wall.
- More authored cinematic command surface.
- Less generic glassmorphism.
- More Base-native high-end sci-fi UI.
- Less fake metrics.
- More public-safe receipts and real state.
- Mono for data. Premium sans for story.
- Motion that explains state, not motion for motion’s sake.
