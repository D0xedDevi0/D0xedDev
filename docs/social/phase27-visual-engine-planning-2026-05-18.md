# Phase 27 Visual Engine Planning Slice — 2026-05-18

Date: 2026-05-18
Status: implemented as a dry-run-safe planning slice

## Why this slice

The social engine roadmap calls for multimodal posts, but live image generation and media uploads should not be bolted directly onto posting paths. This slice adds the deterministic planning layer first so prompts, gates, and brand constraints are testable before any paid image API call or public upload is enabled.

## Implemented files

- `skills/social-engine/scripts/visual-engine-plan.ts`
- `scripts/test-visual-engine-plan.ts`

## What the planner does

`buildVisualPrompt(input)` creates a compact D0xedDev / DEVIO image prompt with:

- Base-blue palette lock: `#0052FF`.
- Electric-blue accent lock: `#0000FF`.
- Premium cyberpunk HUD / dark navy / cyan glow direction.
- Mobile-readable 16:9 social-card output.
- Explicit safety text: no financial advice, no guaranteed profits, no private data, no API keys, no seed phrases.
- Sanitization of URL and secret-looking input before prompt construction.

`planVisualAttachment(input)` returns one of three modes:

- `disabled` — `VISUAL_ENGINE_ENABLED` is not true.
- `dry-run` — visual engine is enabled but `FAL_AI_API_KEY` is missing, or `SOCIAL_DRY_RUN` is true.
- `generate` — all local gates indicate generation may proceed.

The planner does **not** upload media, post publicly, or call Fal.ai yet. It only returns a generation plan and prompt.

## Environment gates to add before live generation

Add to `.env.example` when wiring the generation worker:

```env
# ── Visual Engine (Phase 27) ─────────────────────────────────────────
# Set true to allow social-engine image planning/generation paths.
VISUAL_ENGINE_ENABLED=false
# Fal.ai/Flux image generation API key. Required only when VISUAL_ENGINE_ENABLED=true.
FAL_AI_API_KEY=
```

Current planner inputs already model these gates as `visualEngineEnabled` and `falApiKeyConfigured`.

## Safe integration path

1. Keep `SOCIAL_DRY_RUN=true` while connecting the planner to `content-generator.ts` or `scheduler.ts`.
2. Generate prompts and store them beside dry-run social output for admin review.
3. Add a separate async worker/queue only after prompt quality is approved.
4. Add media-upload adapters per platform after worker output is verified locally.
5. Require explicit admin approval before enabling image generation for live public posts.

## Verification

Run:

```bash
npx tsx scripts/test-visual-engine-plan.ts
```

Expected:

```text
visual engine plan checks passed
```

## Acceptance gates

A Phase 27 visual post path is ready for the next slice when:

- Planner tests pass.
- Prompts include D0xedDev / DEVIO / Base visual identity.
- Prompt seed sanitization strips secret-like material and raw URLs.
- Missing API key and dry-run states return prompt-only plans.
- Live generation remains impossible unless visual engine is enabled, API key is configured, and dry-run is false.
- No media upload or public post is performed by this planning layer.
