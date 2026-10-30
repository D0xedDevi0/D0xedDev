# D0xedDev truth and navigation implementation plan

> **For agentic workers:** native execution with test-driven-development and one independent branch review.

**Goal:** Make the public experience concise, accurate and easy to navigate without breaking existing surfaces.
**Architecture:** Validate and replay the existing token-honesty patch atop the current production branch, then replace only the homepage entry experience and adjust shared navigation. Maintain existing routes and state-changing guardrails.
**Tech Stack:** Next.js, React, TypeScript, existing styling and dependencies.
**Spec:** `docs/superpowers/specs/2026-10-30-d0xeddev-truth-and-navigation-design.md`.

## Global constraints
No invented figures, fake identities, trading/policy changes, unreviewed third-party install, or paid Jev inference. Keep existing URLs; respect reduced motion and keyboard access. No claim of live deployment before verification.

## Review focus
1. Outage must yield null metrics, not zero or synthetic placeholders: token-route and token-stats tests.
2. Partial or malformed external payloads must not elevate to ready: normalizer and route boundary tests.
3. Old unchecked environment contract must not leak to public copy: public identity tests.
4. Mobile and keyboard navigation must work without scroll traps: browser navigation checks.
5. Unsupported claims and marketed endpoints must not be mistaken for live capability: endpoint-doc audit and status checks.

## Task 1: Restore truthful token data
**Files:** `app/api/token/stats/route.ts`, `app/lib/public-status.ts`, `app/token/page.tsx`, `app/components/Footer.tsx`, relevant consumer pages and `scripts/test-token-*-honesty.ts`, `scripts/test-public-token-identity.ts`.

- [ ] Apply prior tests only and run them against baseline, confirming failure for fabricated values and env-overridden identity.
- [ ] Replay prior tested source changes onto the current production base without discarding newer files. Resolve conflicts by retaining both current discovery surface and validated token behavior.
- [ ] Run token and impacted consumer tests and record results. Exercise actual GET handler under mocked upstream failure and real read-only source response; verify no fabricated fields.
- [ ] Commit targeted files after staged secret scan and diff check.

## Task 2: Homepage and navigation
**Files:** `app/page.tsx`, `app/components/NavBar.tsx`, `app/lib/constants.ts`, associated focused tests and CSS as needed.

- [ ] Add failing tests for concise entrypoint, preserved route destinations, avoidance of fake metrics and public admin demotion; run tests and confirm the expected failure.
- [ ] Implement original Base-native editorial homepage with one clear primary path, concise descriptions, existing working routes, accessibility, and minimal deliberate motion.
- [ ] Run focused tests, Next build and relevant regression checks. Browser-check desktop and 375px mobile, links, keyboard, reduced motion and overflow. Record caveats.
- [ ] Commit targeted files after staged secret scan and diff check.

## Task 3: Reconcile discovery and release
**Files:** `public/llms.txt`, `app/.well-known/ai-catalog.json/route.ts`, discovery tests and documentation where supported by direct evidence.

- [ ] Test and correct paid vs free/unavailable classification against actual handlers and current public route checks; preserve existing routes and no payment changes.
- [ ] Run full relevant checks, examine diff and obtain one independent whole-branch review. Fix material findings and re-run impacted checks.
- [ ] Validate deployment permissions, exact release branch and remote SHA before any production write. Follow hosted environment restrictions; report any gating as pending. Only after a verified actual launch, publish the requested X update and verify by readback.
