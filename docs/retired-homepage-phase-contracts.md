# Retired: homepage phase contracts (phase 3-18, awwwards, base-azul)

**Status:** retired. Do not restore without replacing the redesign contract.

## What was retired

17 standalone source-scan contracts and their `test:*` npm scripts:

- `test-phase3-neural-core`, `test-phase4-premium-interactions`,
  `test-phase5-proof-culture-depth`, `test-phase6-signal-constellation`,
  `test-phase7-origin-transmission`, `test-phase8-agent-collab-orbit`
- `test-phase10-live-ops-horizon`, `test-phase11-system-telemetry`,
  `test-phase12-command-spine`, `test-phase13-social-proof-relay`,
  `test-phase14-trust-custody-layer`, `test-phase15-founder-signal-gallery`,
  `test-phase16-agent-reputation-grid`, `test-phase17-live-ops-horizon-console`,
  `test-phase18-operator-trust-deck`
- `test:awwwards-visual-system`, `test:base-azul-upgrade`

## Why

They were **not** merely stale - they were **contradicted by a live contract**.

`scripts/test-homepage-nav-contract.ts` is the 2026-10-30 "truth and
navigation" redesign contract. It *passes*, and it asserts the homepage must
NOT render the premium/phase widgets:

    PremiumInteractionLayer, HomepageScrollStory, BaseAzulUpgradeSection,
    SignalConstellationSection, DevioNeuralCoreSection
    -- "homepage should not surface fabricated live figures or premium widgets"

The homepage is now a concise decide/learn surface (framing-motion + `AgentAura`
+ `BaseSignalField` + `HOME_DESTINATIONS`). Restoring the retired sections to
make these tests pass would have broken the redesign contract instead.

## Evidence recorded at retirement time

- Every marker these tests demanded (`FOUNDER_SIGNAL_GALLERY`,
  `AGENT_REPUTATION_GRID`, `TRUST_CUSTODY_LAYERS`, `SYSTEM_TELEMETRY_SIGNALS`,
  `COMMAND_SPINE_STEPS`, `SOCIAL_PROOF_RELAY_BEATS`, `LIVE_OPS_HORIZON_*`,
  `OPERATOR_TRUST_DECK`, the "Paraswarm Market" CTA, `DevioNeuralCore`) existed
  **only inside the retired test files**.
- No other test, runner, or aggregate script enumerated them (no aggregate
  test script exists).
- The component files survive in the tree, now unimported by anything:
  `app/components/DevioNeuralCore.tsx`, `app/components/PremiumInteractionLayer.tsx`.

## Deliberately not done

The orphaned components were **left in place**. Deleting product code is a
separate, larger decision than retiring a test; they are dead code, recorded
here rather than silently removed.

## Recovery

Everything is recoverable from git history. Last commit containing all 17
files: `f5ba683`.
