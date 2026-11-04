# Living Network Private Studio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use the installed test-driven-development and verification-before-completion skills. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a private-first, zero-network Studio where someone makes or brings a Person, starts a Build Story, reloads, exports and deletes their own draft without claiming verification or money.

**Architecture:** A pure versioned codec owns validation/serialization. A client-only Next page owns user input and localStorage, with initial state empty until mount. Nothing touches the existing registry, feed, agents, escrow or live runtimes.

**Tech Stack:** Next.js 16, React 19, TypeScript, node assertions via `tsx`, browser `localStorage`.

**Spec:** `docs/superpowers/specs/2026-11-04-living-network-design.md`

## Global Constraints

- No LLM calls, signing, new credentials, posting, deployment, payments, agent execution or changes to D0xedDev/CORNRØW/Mr.BATES.
- Private-first. An external agent is declared but never fetched or verified. Attribution defaults to `unknown`.
- No public feature navigation until server-side identity, moderation and publishing exist; page is directly accessible by URL for local preview.
- No secrets in drafts or exports; user-entered mission and evidence must be treated as potentially sensitive and never emitted to an external endpoint.
- No test should write to any live data file. Commit only explicit feature paths.

## Review Focus

- Corrupted or future-version localStorage: ignore and show a recoverable empty draft; test codec.
- Unknown fields containing credentials: strip them rather than persist or export; test codec.
- Blank/oversized input: reject or cap before save; test codec and UI.
- Reload from local storage without hydration mismatch: client-only load in effect; exercise browser.
- A linked agent cannot gain verified status or network calls from editing a draft; test state model and inspect browser requests.

---

### Task 1: Versioned private draft codec

**Files:** Create `app/lib/living-network-draft.ts`; create `scripts/test-living-network-draft.ts`.

**Interfaces:** `export const LIVING_NETWORK_KEY`, `export type LivingNetworkDraft`, `export function parseLivingNetworkDraft(input: unknown): LivingNetworkDraft | null`, `export function exportLivingNetworkDraft(draft: LivingNetworkDraft): string`. Person fields `kind: 'new'|'linked'`, `name`, `mission`, `linkLabel`, `permissions: {read:false,draft:true,publish:false,spend:false,deploy:false}`, `verification:'unverified'`; Story fields `intent`, `artifactUrl`, `attribution:'unknown'`, `status:'private-draft'`. The codec uses version `1` and permits no additional fields. No claim of executed work.

- [ ] Step 1: Write failing tests for valid round-trip, unknown-field stripping, malformed/future payload rejection, safe plain URL validation, and default states.
- [ ] Step 2: Run `./node_modules/.bin/tsx scripts/test-living-network-draft.ts`; confirm failure due to missing codec.
- [ ] Step 3: Implement codec using explicit allowlisted fields, length limits and plain HTTP(S) artifact URL only; reject all other shapes. Ensure exported JSON re-parses.
- [ ] Step 4: Re-run the targeted test; confirm 0 failures.
- [ ] Step 5: Commit explicit codec/test paths with spec/plan at final gate.

### Task 2: Private client studio

**Files:** Create `app/studio/page.tsx`; create `scripts/test-living-network-studio.ts`.

**Interfaces:** import codec from Task 1; localStorage key constant; forms for Person and Story with create/bring mode; JSON Blob export; explicit delete; error display. Never POST or fetch from this page. LocalStorage includes only allowlisted codec fields. Users must confirm they understand their drafts are stored in this browser.

- [ ] Step 1: Write a failing page contract test for route existence, mode labels, privacy notice, local persistence/export/delete, and absence of network-post/invoke instructions.
- [ ] Step 2: Run `./node_modules/.bin/tsx scripts/test-living-network-studio.ts`; confirm expected missing-page failure.
- [ ] Step 3: Implement the page with local draft state loaded on mount and safe inline confirmation. Keep choices usable without wallet.
- [ ] Step 4: Re-run the targeted test; confirm pass, then run codec tests and `./node_modules/.bin/tsc --noEmit --pretty false`.
- [ ] Step 5: Exercise browser at desktop/mobile with create → story → reload → export → delete, and inspect network requests; fix any failures.

### Task 3: Whole-branch validation and handoff

**Files:** No additional production files; update docs only for an actual design discrepancy.

- [ ] Step 1: Run both feature tests, `npm run build`, `npm run typecheck:quality` and suitable existing adjacent tests; capture exit codes and counts.
- [ ] Step 2: Run `git diff --check` and explicit secret scan of staged feature files; inspect `git diff` and status to exclude unrelated files.
- [ ] Step 3: Obtain one independent read-only review of the feature branch; fix actionable findings and rerun affected tests.
- [ ] Step 4: Commit only `docs/superpowers/specs/2026-11-04-living-network-design.md`, `docs/superpowers/plans/2026-11-04-living-network-private-studio.md`, `app/lib/living-network-draft.ts`, `app/studio/page.tsx`, and two feature tests. Do not push or deploy.
