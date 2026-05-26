# Phase 30 — Autonomy Decision Receipts

## Summary

Phase 30 now emits review-first autonomy decision receipts alongside the autonomous goal prompt context. Receipts summarize the generated plan, recommended actions, safety gates, and explicit side-effect posture without posting, trading, calling providers, or carrying approval phrases/secrets into review surfaces.

## What changed

- Added `AutonomyDecisionReceipt` types and helpers in `skills/social-engine/scripts/autonomous-decision-engine.ts`.
- Added `buildAutonomyDecisionReceipt` for a compact, reviewable receipt from an `AutonomousGoalPlan`.
- Added `buildAutonomyDecisionReceiptPromptContext` so the operator prompt can include the receipt in public-safe language.
- Wired `skills/social-engine/scripts/one-shot-autonomous-decision-plan.ts` to return both `plan` and `receipt` in JSON mode and append the receipt block in prompt mode.
- Extended autonomy tests to cover:
  - pending-review receipt status,
  - no live social/trading/provider side effects,
  - review-first safety gate wording,
  - secret/approval phrase redaction,
  - one-shot runtime JSON/prompt output.

## Receipt contract

```json
{
  "kind": "autonomy_decision_receipt",
  "generatedAt": "2026-05-26T00:00:00.000Z",
  "source": "one-shot-autonomous-decision-plan",
  "summary": {
    "status": "active",
    "autonomyTier": "review_first",
    "sleepWakeState": "awake",
    "dailyGoalCount": 3,
    "weeklyGoalCount": 1,
    "recommendedActionCount": 8
  },
  "review": {
    "status": "pending_review"
  },
  "sideEffects": {
    "livePostExecuted": false,
    "tradeExecuted": false,
    "providerCallExecuted": false
  },
  "safetyGates": [
    "Review required before any platform write.",
    "Live social approval remains separate from trading approval."
  ],
  "recommendedActions": [],
  "constraints": []
}
```

## Safety posture

- Receipts are advisory/review-first artifacts only.
- Receipt generation records `livePostExecuted=false`, `tradeExecuted=false`, and `providerCallExecuted=false`.
- Receipt gates reiterate that live social approval and trading approval remain separate.
- Approval phrases, env var names, credential-like markers, bearer tokens, provider key prefixes, and password/private-key wording are scrubbed before receipt/prompt output.
- Runtime output can be reviewed by Cody/admin without implying execution approval.

## Verification

Run:

```bash
npm run test:social-autonomy
SOCIAL_DRY_RUN=true SOCIAL_LIVE_POSTING_APPROVED= npx tsx skills/social-engine/scripts/one-shot-autonomous-decision-plan.ts --prompt
npx tsc --noEmit --target es2022 --module esnext --moduleResolution bundler --esModuleInterop --skipLibCheck skills/social-engine/scripts/autonomous-decision-engine.ts skills/social-engine/scripts/one-shot-autonomous-decision-plan.ts skills/social-engine/tests/test-autonomous-decision-engine.ts
```

Expected result:

- autonomy tests pass,
- prompt output includes `Autonomy decision receipt:`,
- prompt output shows side effects as false,
- prompt output does not contain approval phrases or secret-looking strings,
- no live social/trading/provider side effects occur.
