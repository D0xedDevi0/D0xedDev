# Studio evidence pilot implementation plan

> **For agentic workers:** Execute natively with test-driven-development and independent final review.

**Goal:** One local-only artifact handoff. **Stack:** TypeScript, browser Web Crypto, Next.js. **Spec:** `docs/superpowers/specs/2026-11-21-studio-evidence-design.md`.

- [ ] RED: `node --test scripts/test-studio-evidence.mjs` requires `createReceipt(title, file)` and `verifyReceipt(text, file)` from `app/lib/studio-evidence.ts` to accept exact bytes and reject equal-length altered bytes, extra fields, oversized input and invalid title. Exact receipt keys: `type`, `version`, `title`, `sha256`, `bytes`.
- [ ] GREEN: implement via Web Crypto with a 16 MiB artifact limit and 4 KiB JSON limit. Require strict keys/values; return false for byte mismatch; reject malformed input. Cover empty and non-ASCII files and test that the file name is absent.
- [ ] Wire creator and recipient into `app/studio/EvidenceHandoff.tsx` using labeled file inputs and status messages. Require explicit share consent before export. Add `Open Studio` as the homepage primary action, preserving the API link. Exercise import and private-field separation from the built app.
- [ ] Verify the existing private draft tests, the new verifier coverage, and the compiled app; commit touched paths explicitly. Collect pilot outcomes separately; do not count local tests as users.
