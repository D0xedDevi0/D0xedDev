# Phase 6: Signal-to-Post Draft Queue Safety Posture

Date: 2026-05-15
Status: implemented as a review-first Phase 6 slice

## What shipped

Phase 6 connects the paper trading signal lane to the private admin social cockpit without enabling live autonomous posting or trade execution.

- Added a pure signal draft queue model:
  - `app/api/admin/social/signal-draft-model.ts`
  - Builds X-sized drafts from normalized public trading signals.
  - Preserves signal metadata: token, pool, pair, outcome, safety score, risk score, flags, thesis.
  - Tracks item states: `pending`, `approved`, `rejected`, `unsafe`, `posted`.
  - Writes audit receipts for every admin action.
- Added wallet-gated admin API:
  - `app/api/admin/social/signal-drafts/route.ts`
  - Reuses the existing signed admin message format: `devio:admin:<pathname>:<timestamp>`.
  - Requires a signature for `/api/admin/social/signal-drafts` specifically; metrics/queue signatures are not reused.
  - Rejects stale timestamps outside ±5 minutes.
- Added private dashboard panel:
  - `app/admin/social/page.tsx`
  - Shows signal draft counts, safety summary, editable draft copy, signal metadata, risk flags, and review buttons.
  - Merges signal draft receipts into the existing admin review receipts section.
- Added storage seed:
  - `skills/social-engine/data/signal-draft-queue.json`
- Added targeted test:
  - `scripts/test-admin-social-signal-drafts.ts`

## Safety posture

- Live posting remains disabled by design.
  - API responses return `livePostingEnabled: false`.
  - The dashboard labels the panel `review-first / no auto-post`.
  - `approved` means admin-reviewed draft approval only; it does not call X write APIs.
  - `posted` is a manual receipt state for admins to mark external/manual publication, not an automatic publisher.
- Trading remains paper-only in this slice.
  - The signal source is the public/paper signal log at `skills/trading-engine/data/signals-log.json`.
  - Safety fields expose the configured limits and whether live execution is enabled.
  - No trade execution function is called from the signal draft API or UI.
- Public leakage is avoided.
  - Draft details, receipts, signatures, and notes live behind wallet-gated admin API only.
  - Public status should only expose aggregate counts if needed later.
- Auditability is first-class.
  - Every review action records actor wallet, final text, optional previous text, note, action, and timestamp.
  - Malformed queue files normalize to safe empty/sanitized queues instead of crashing the cockpit.
- X-length guardrail is enforced.
  - Draft generation truncates to 280 chars.
  - Review actions reject edited copy longer than 280 chars.

## Admin flow

1. Open `/admin/social`.
2. Connect the admin wallet.
3. Click `Sign & Load Ops`.
4. Sign all endpoint-specific messages:
   - `/api/admin/social/metrics`
   - `/api/admin/social/queue`
   - `/api/admin/social/signal-drafts`
5. Review generated signal drafts:
   - edit copy if needed;
   - add optional receipt note;
   - choose `Approve Draft`, `Reject`, `Mark Unsafe`, or `Mark Posted`.

## Next safe Phase 6 upgrades

- Add a public aggregate-only metric for pending signal drafts, with no draft text or receipts.
- Add seed fixtures for realistic signal examples so the cockpit always has a demo state in staging.
- Add an explicit final publisher adapter only after:
  - X read/write credentials are installed and verified;
  - Cody gives explicit admin approval for live autonomous posting;
  - safety review confirms no trade execution path is coupled to post approval.
- Add pagination/search once signal draft receipts grow beyond the latest 25 items.
