# Phase 30 — Autonomy Memory System

## Summary

Phase 30 now includes a public-safe autonomy memory layer for long-term strategy, interaction, and event recall. The memory system is advisory only: it converts sanitized historical signals into recommendations for the autonomous decision engine without posting, trading, calling providers, reading secrets, or bypassing approval gates.

## What changed

- Added `buildAutonomyMemoryPlan` to the social-engine autonomous decision model.
- Added `buildAutonomyMemoryPromptContext` for sanitized prompt/context output.
- Extended runtime snapshot wiring to read optional `skills/social-engine/data/autonomy-memory.json`.
- Threaded memory recall into the main autonomous goal plan and prompt context.
- Added regression tests for:
  - winning strategy recall,
  - fatigued/blocked strategy risk recall,
  - safe interaction opportunities,
  - event/risk recall,
  - prompt-context sanitization,
  - runtime wiring from snapshot to goal context.

## Runtime data shape

The optional runtime file is:

```json
{
  "strategies": [
    {
      "id": "strategy-1",
      "label": "Base safety receipts beat generic hype",
      "status": "winning",
      "topic": "Base security",
      "style": "scam-alert",
      "confidence": 0.91,
      "lastSeenAt": "2026-05-19T12:00:00.000Z",
      "lesson": "Lead with scanner receipts, then give builders a clean checklist."
    }
  ],
  "interactions": [
    {
      "id": "interaction-1",
      "platform": "x",
      "intent": "collab",
      "sentiment": "positive",
      "topic": "x402 agents",
      "outcome": "queued_reply",
      "occurredAt": "2026-05-19T14:30:00.000Z",
      "summary": "Asked for a builder-safe x402 explainer thread."
    }
  ],
  "events": [
    {
      "id": "event-1",
      "type": "market_shift",
      "severity": "high",
      "topic": "Base TVL breakout",
      "occurredAt": "2026-05-19T10:00:00.000Z",
      "summary": "Base TVL accelerated while scanner risk stayed elevated."
    }
  ]
}
```

## Safety posture

- Memory recall is advisory-only and review-first.
- Sensitive credential phrases and approval phrases are scrubbed from memory context.
- Authors/private identifiers are not carried into prompt context.
- Live posting approval never implies trade execution approval.
- Kill switch pauses memory use into observation-only mode.
- Missing `autonomy-memory.json` fails soft to empty recall.

## Verification

Run:

```bash
npm run test:social-autonomy
SOCIAL_DRY_RUN=true SOCIAL_LIVE_POSTING_APPROVED= npx tsx skills/social-engine/scripts/one-shot-autonomous-decision-plan.ts --prompt
```

Expected result:

- autonomy tests pass,
- prompt output includes `Autonomy memory:` when runtime memory is present,
- prompt output does not contain approval phrases or secret-looking strings,
- no live social/trading/provider side effects occur.
