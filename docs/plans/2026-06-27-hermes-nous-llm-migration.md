# Hermes / Nous LLM Migration Plan

**Date:** 2026-06-27
**Branch:** `claude/hermes-llm-migration-plan-k0cb58`
**Author:** D0xed Dev (for BasedNUKEM / Cody)

## Goal

Cut LLM spend on the social / alpha / cron workflows by moving the **default**
brain off premium models (Claude Opus, Grok) onto a cheap-but-capable stack:

```
GLM-5.2 (Ollama Cloud)  →  Nous Hermes-4-405B  →  Groq (free)  →  OpenRouter (cheap)  →  local Ollama ($0 net)  →  Anthropic (demoted)  →  xAI/Grok (demoted)
```

Keep premium providers in the codebase as **reversible, off-by-default fallbacks**
(decision: *demote, don't delete*). Everything is driven by `LLM_PROVIDER_ORDER`,
so the whole chain can be re-tuned by editing one env string — no code redeploy.

## Decisions (locked with Cody)

| Topic | Decision |
|---|---|
| Copilot | Dev-workflow only — replace the GitHub Copilot coding-agent with the Hermes agent for building/ops. **No runtime "copilot" provider exists in the code**; `.github/copilot-instructions.md` is left untouched. |
| Grok / Anthropic | **Demote, don't delete** — keep in the router + `/model` menu, moved to the end of the chain, off by default. |
| Primary brain | **`glm-5.2:cloud`** (Ollama Cloud) primary → **`Hermes-4-405B`** (Nous) second → small local model as the `$0` net. |
| Keys | `sk-nous-…` is a **Nous inference API key** (`NOUS_API_KEY`), wired into `lib/llm-router.ts`. The Hermes *agent* container uses OAuth (`hermes setup --portal`) — separate auth path. The keys pasted in chat were **rotated**. |

## Two planes

### Plane A — In-repo router migration (this change)

| File | Change |
|---|---|
| `lib/llm-router.ts` | Add `nous` provider (`callNous`, OpenAI-compatible, `NOUS_BASE_URL` default `https://inference-api.nousresearch.com/v1`, `NOUS_MODEL` default `Hermes-4-405B`, `NOUS_API_KEY`) with **env-configurable cost tracking**. Repoint `ollama` default → `glm-5.2:cloud` with optional cloud cost tracking. Add `ollama_local` provider (`OLLAMA_LOCAL_MODEL` default `qwen2.5:7b`) as the genuinely-free net. New default chain. |
| `skills/social-engine/scripts/model-registry.ts` | Add `nous` to `ModelProvider`; add `glm-5.2:cloud` + `Hermes-4-405B` entries at the top of the `/model` menu. All existing entries (Claude lineup, DeepSeek, Llama, Grok, Qwen) kept. |
| `skills/social-engine/scripts/generate-and-post-reply.ts` | Replace the hardcoded `api.x.ai` (Grok) fetch with `callLlmWithFallback()` so it follows the chain. |
| `app/api/devio-chat/health/health-model.ts` | Add `nous` to `providersConfigured`, the cloud-ready signal, and the default provider order readout. |
| `.env.example` | New `NOUS_*` block; `OLLAMA_MODEL=glm-5.2:cloud` + `OLLAMA_LOCAL_MODEL` + cost knobs; updated `LLM_PROVIDER_ORDER`; demotion comments. |
| `lib/env-validator-unified.ts` | Add a `NOUS_API_KEY` soft warning. |
| `docs/ENV_VARS.md` | Add `NOUS_API_KEY` store-placement row. |
| Tests | `scripts/test-chat-health.ts` (default-order + nous), `scripts/test-llm-router-config.ts` (model expectations). |

#### Budget-tracking note (important)

The pre-existing router treats the `ollama` path as **free** (adds `$0` to the
budget meter). `glm-5.2:cloud` is **paid** (billed via Ollama Cloud), so the
`LLM_BUDGET_LIMIT_USD` guard would be blind to it. This change adds
**env-configurable** per-token cost knobs (`OLLAMA_COST_PER_TOKEN`,
`NOUS_INPUT_COST_PER_TOKEN`, `NOUS_OUTPUT_COST_PER_TOKEN`, default `0`). Set them
to the provider's real published rates so the budget guard tracks spend. The
genuinely-local `ollama_local` provider stays untracked (free).

The budget guard is a **deliberate hard stop**: once `LLM_BUDGET_LIMIT_USD` is
hit, *all* providers are blocked (including the free local net). The local net
covers provider **outages / rate-limits**, not budget exhaustion.

### Plane B — VPS runbook (run on the box; not repo code)

```bash
# 1. Hermes agent — install / update the "D0xed Dev agent"
curl -fsSL https://hermes-agent.nousresearch.com/install.sh | bash
hermes setup --portal                       # OAuth → ~/.hermes/auth.json; enables Tool Gateway
hermes config set terminal.backend docker   # container isolation
hermes model                                # pick agentic model
hermes moa configure                        # (optional) Mixture-of-Agents preset

# 2. Ollama Cloud — GLM as primary brain (no local RAM used)
ollama signin                               # uses OLLAMA_API_KEY
ollama launch hermes --model glm-5.2:cloud
ollama pull qwen2.5:7b                       # optional local $0 fallback (fits 16GB)

# 3. Repo runtime — set the new env on the VPS, then reload PM2
pm2 reload ecosystem.config.js --env production
```

## Model / cost reality (16GB RAM VPS)

- `:cloud` models run on Ollama's infra → **0 local RAM**, billed per use.
- Local models on 16GB cap at ~7–14B quantized → free, quality-limited → net only.
- Confirm current `glm-5.2:cloud` and Nous Hermes-4 pricing before setting the
  cost knobs + `LLM_BUDGET_LIMIT_USD`. (Do not hardcode unverified prices.)

## Safety / rollback

- All ordering is `LLM_PROVIDER_ORDER` env → instant revert by resetting the string.
- Change is additive: every existing provider/model id is preserved, so the
  `/model` menu and existing tests keep working.
- `SOCIAL_DRY_RUN` / `FARCASTER_DRY_RUN` gates unchanged — stay `true` until the
  new chain is verified live on the VPS.
- Keys live only in `.env` (gitignored) / host secret store — never committed.

## Verification

- `npx tsc --noEmit` (type-check), `npm run lint`.
- `npx tsx skills/social-engine/tests/test-telegram-model-command.ts`
- `npm run test:chat-health`
- On the VPS, one live one-shot through `glm-5.2:cloud` and `Hermes-4-405B`
  before flipping cron defaults off dry-run.

## Growth roadmap (influencer vision)

1. **Cost consolidation** (this change) — cheap default brain, premium on demand.
2. **Quality** — Hermes MoA + `learn` skills for persona consistency.
3. **Capability** — Tool Gateway (image / TTS / browser) feeds the existing
   visual-media engine + media review queue.
4. **Scale** — more PM2 cron slots / multi-account orchestration off one cheap brain.

> Reality check: platform automation policies (X et al.) mean we engineer for
> *quality + consistency* and keep the existing dry-run + human-review gates —
> that's the durable path, not policy-violating "undetectable" automation.
