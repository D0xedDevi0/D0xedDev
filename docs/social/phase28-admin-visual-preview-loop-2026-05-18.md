# Phase 28 — Admin Visual Preview Loop

Date: 2026-05-18

## Goal

Continue the visual-engine roadmap after Phase 27 by adding a wallet-gated admin preview loop that turns post copy into a sanitized D0xedDev / DEVIO visual prompt and an audit receipt without calling any image provider, uploading media, or posting publicly.

## Built

- `app/api/admin/social/visual-preview/visual-preview-model.ts`
  - Pure preview builder around `planVisualAttachment`.
  - Sanitizes copy/style/topic/platform through the visual prompt sanitizer.
  - Reports gates: `VISUAL_ENGINE_ENABLED`, `FAL_AI_API_KEY`, `SOCIAL_DRY_RUN`, `SOCIAL_LIVE_POSTING_APPROVED`.
  - Hard-codes `providerCallAllowed: false` and `livePostAllowed: false` for this phase.
  - Creates append-only preview receipts.

- `app/api/admin/social/visual-preview/route.ts`
  - Wallet-signed GET for preview receipt history.
  - Wallet-signed POST for creating a prompt-only preview + receipt.
  - Reuses the `devio:admin:<pathname>:<timestamp>` signature shape.

- `app/admin/social/page.tsx`
  - Adds a signed visual-preview message to Sign & Load Ops.
  - Adds Visual Planner admin preview form.
  - Shows preview output, gates, and recent preview receipts.
  - Labels the flow as `preview-only`; provider calls and live posting remain disabled.

- `scripts/test-admin-social-visual-preview.ts`
  - Contract test for sanitizer, gates, dry-run behavior, and receipt creation.

## Safety posture

This phase intentionally does **not** generate images. It only creates a prompt preview and receipt.

Disabled by design:

- Provider calls
- Media uploads
- Public/social posting
- Live visual attachment

The admin endpoint returns:

- `mode: "preview-only"`
- `providerCallsEnabled: false`
- `livePostingEnabled: false`

## Verification

Targeted test:

```bash
SOCIAL_DRY_RUN=true VISUAL_ENGINE_ENABLED=false npx tsx scripts/test-admin-social-visual-preview.ts
```

Type check:

```bash
npx tsc --noEmit --pretty false --incremental false
```

Expected result: clean.

## Next phase

P3 should add the media attachment metadata pipeline:

1. Define generated-media receipt shape.
2. Persist media artifacts/URLs/checksums in a review-only store.
3. Attach approved media receipts to post receipts.
4. Keep provider generation and live post attachment behind explicit gates.
