# Phase 30: Market Condition → Social Narrative Pipeline

Date: 2026-05-19
Status: implemented as an advisory/review-first Phase 30 slice

## What shipped

Phase 30 now has a pure market narrative planner inside the autonomous decision engine. It converts market conditions and scanner summaries into safe social narrative focus without posting, trading, calling providers, or reading secrets.

- Added market narrative types and planner helpers in:
  - `skills/social-engine/scripts/autonomous-decision-engine.ts`
- Added runtime snapshot wiring:
  - `buildAutonomousGoalPlanFromRuntimeSnapshot(...)` now accepts `tradingSignals` and public market env metrics.
  - `skills/social-engine/scripts/one-shot-autonomous-decision-plan.ts` reads `skills/trading-engine/data/signals-log.json` and passes it into the runtime plan.
- Added prompt context surfacing:
  - `buildAutonomousGoalPromptContext(...)` includes a compact `Market narrative:` block when available.
  - `buildMarketNarrativePromptContext(...)` can be used independently for market-copy prompts.
- Added npm script:
  - `npm run test:social-autonomy`

## Inputs

The planner is deterministic and public-safe. Supported runtime inputs:

- `SOCIAL_MARKET_BASE_TVL_CHANGE_24H_PCT`
- `SOCIAL_MARKET_DEVIO_PRICE_CHANGE_24H_PCT`
- Trading signal summary or signal log fields:
  - `total`
  - `buy`
  - `caution`
  - `block`
  - `averageSafetyScore`
  - `invalidatedSignals`
  - top signal metadata: `pair`, `outcome`, `safetyScore`, `riskScore`, `liquidityEth`, `thesis`, `contractFlags`

## Narrative postures

- `risk_on`: Base TVL, $DEVIO, or safe scanner clusters support calm builder/alpha narrative.
- `risk_off`: risk filters, blocked signals, invalidations, or cooldowns shift content toward safety education.
- `mixed`: no major trigger; keep steady builder education.
- `observe`: kill switch active; no drafts are recommended.

## Safety posture

- All output is advisory strategy only.
- Recommended copy always remains `draft_review`.
- No market narrative can trigger trade execution, wallet transfer, or platform write.
- Kill switch pauses draft recommendations and forces observe mode.
- Prompt contexts are checked to avoid leaking raw approval strings, tokens, secrets, or private keys.

## Verification

Targeted test:

```bash
npm run test:social-autonomy
```

Expected pass count at implementation time: 16 tests.

Key covered behaviors:

- Risk-on market inputs produce Base/x402/$DEVIO alpha narrative.
- Risk-off scanner inputs produce scam/safety education narrative.
- Kill switch pauses market narrative drafts.
- Runtime snapshot wiring includes market narrative without leaking raw env approvals.
