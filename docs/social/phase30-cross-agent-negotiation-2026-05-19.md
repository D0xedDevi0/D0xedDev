# Phase 30 — Cross-Agent Negotiation

Date: 2026-05-19
Status: Implemented in advisory/review-first mode

## Goal

Let the social engine, trading scanner, and scam detector share a normalized context packet before the autonomous decision layer turns market signals into narrative tasks.

This is **not** an execution lane. It is a safety-first negotiation layer that converts disagreement into reviewable recommendations.

## What shipped

- `buildCrossAgentNegotiationPlan(input)`
  - Normalizes social pressure, trading summaries, top scanner signals, and scam-detector verdicts.
  - Produces participant stances for:
    - `social`
    - `trading`
    - `scam_detector`
  - Resolves consensus into:
    - `growth_watch`
    - `market_watch`
    - `risk_escalation`
    - `observe`
  - Emits shared context and recommended actions that are all review/advisory only.

- `buildCrossAgentNegotiationPromptContext(plan)`
  - Turns the plan into public-safe prompt context.
  - Redacts dangerous terms via the same topic sanitizer used by self-healing planning.
  - Avoids approval phrases, keys, secrets, or live execution verbs.

- Runtime snapshot wiring
  - `buildAutonomousGoalPlanFromRuntimeSnapshot(...)` now builds a negotiation packet from:
    - signal draft queue counts
    - market narrative/trading signal summaries
    - optional `tradingSignals.scamDetector`
    - live/dry-run safety posture
  - `buildAutonomousGoalPromptContext(...)` now includes a compact cross-agent negotiation section.

## Safety posture

Hard constraints stay in the plan:

- Cross-agent negotiation is advisory context sharing only.
- Review gates remain required before any social platform write.
- No trade execution, wallet transfer, or buy/sell instruction may come from negotiation output.
- No autonomous live write is allowed from cross-agent negotiation decisions.

If the kill switch is active, consensus becomes `observe`, status becomes `paused`, and no recommended actions are emitted.

## Behavior examples

### Scam detector veto

When trading/social want attention but scam detector returns `BLOCK`, low safety score, or critical flags:

- Consensus: `risk_escalation`
- Social action: draft a safety-first/scam-education review item
- Trading action: monitor only; no execution path
- Scam detector action: surface flags as shared context

### Clean watchlist growth signal

When trading signals are constructive and scam detector is clean:

- Consensus: `growth_watch` if live trading posture is enabled, otherwise `market_watch`
- Social action: draft a growth-watch recap with NFA/safety framing
- Trading action: keep telemetry flowing as context only
- Scam detector action: continue sampling before escalation

## Verification

Focused test command:

```bash
npx tsx skills/social-engine/tests/test-autonomous-decision-engine.ts
```

Coverage added:

- Risk-escalation path when scam detector blocks a trading signal.
- Public-safe prompt context with action-oriented negotiation summary.
- Runtime snapshot wiring into autonomous plan and prompt context.
