# Environment variables — which store, read where

_Last updated: 2026-06-09_

After the VPS → Hermes credential rehydrate, secrets live in **three separate
stores** that do **not** sync to each other. A value being in one does not put it
in the others, so a feature only works if its var is in the store that its
runtime actually reads:

| Store | Read by | Set via |
|-------|---------|---------|
| **Vercel project env** | the Next.js app at request/build time (`app/**`, `lib/**` imported by routes) | Vercel dashboard / `vercel env` |
| **GitHub repo secrets** | CI/CD workflows only (`${{ secrets.* }}` in `.github/workflows/**`) | repo Settings → Secrets → Actions |
| **Hermes / VPS `.env`** | the long-running engine + x402 server (`skills/**`, `devio-x402-server/**`, ops scripts) | the VPS `.env` / process env |

Canonical validation lives in `lib/env-validator-unified.ts` and
`scripts/validate-env.ts` — this doc is the **store-placement** map that those
don't cover.

## Operationally-critical vars

> ✅ = needed in that store for the feature to work. Status is from the
> 2026-06-08 rehydrate; verify against the live stores.

| Var | Purpose | Read by (runtime) | Vercel | Actions | Hermes | Rehydrate status |
|-----|---------|-------------------|:------:|:-------:|:------:|------------------|
| `NOUS_API_KEY` / `NOUS_BASE_URL` / `NOUS_MODEL` | **Nous Hermes-4** — second in the chain, primary cloud fallback (`lib/llm-router`) | Vercel chat route **and** Hermes engine | ✅ | – | ✅ | **new** — add to Vercel + Hermes |
| `OLLAMA_MODEL` (`glm-5.2:cloud`) / `OLLAMA_API_KEY` / `OLLAMA_COST_PER_TOKEN` | **primary brain** — GLM-5.2 via Ollama Cloud; `ollama signin` on the host, key is daemon-side | Hermes engine (VPS daemon) | – | – | ✅ | **new** — VPS daemon signin |
| `OLLAMA_LOCAL_MODEL` / `OLLAMA_LOCAL_BASE_URL` | local `$0` net (e.g. `qwen2.5:7b`) for outages/rate-limits | Hermes engine (VPS) | – | – | ◻︎ | optional |
| `OPENROUTER_API_KEY` / `OPENROUTER_API_KEYS` | LLM provider for **Ask Devio chat** + social engine (`lib/llm-router`) | Vercel chat route **and** Hermes engine | ✅ | – | ✅ | present (Hermes + repo) — **confirm in Vercel** |
| `XAI_API_KEY` | LLM fallback — **demoted**, end of chain (`lib/llm-router`) | same as above | ✅ | – | ✅ | present |
| `ANTHROPIC_API_KEY` | LLM fallback — **demoted**, premium last resort (`lib/llm-router`) | same as above | ✅ | – | ✅ | present |
| `GROQ_API_KEY` | LLM tier — free cloud | same as above | ◻︎ optional | – | ◻︎ | **missing** (OpenRouter covers it) |
| `LLM_PROVIDER_ORDER` | provider fallback order; set `nous,groq,openrouter` on serverless to skip dead localhost-Ollama | Vercel chat route | ✅ recommended | – | – | n/a (config) |
| `DEVIO_CHAT_ENABLED` / `DEVIO_CHAT_RATE_LIMIT` | chat kill-switch + per-IP limit | Vercel chat route | ✅ | – | – | n/a (config) |
| `BASESCAN_API_KEY` | contract **verification** AND the `/api/flywheel/history` route | Actions + Hermes **and** Vercel | ✅ | ✅ | ✅ | **missing everywhere** — blocks verify + flywheel route |
| `ALCHEMY_API_KEY` / `BASE_RPC_URL` | onchain RPC for deploy/verify + app routes | Vercel + Actions + Hermes | ✅ | ✅ | ✅ | `BASE_RPC_URL` synced; check `ALCHEMY_API_KEY` |
| `DATABASE_URL` | Prisma / agent registry (`devio-x402-server`) | Hermes (x402 server) + Actions deploy | – | ✅ | ✅ | **missing** — DB features down |
| `JWT_SECRET` / `SESSION_SECRET` | auth/session signing (`devio-x402-server`) | Hermes + Actions | – | ✅ | ✅ | `JWT_SECRET` synced; `SESSION_SECRET` **missing** |
| `SENTRY_AUTH_TOKEN` / `SENTRY_ORG` / `SENTRY_PROJECT` | release + error reporting (`sentry-release.yml`) | Actions | – | ✅ | – | **missing** — release workflow no-ops |
| `OPERATOR_PLANE_HEALTH_URL` | health monitoring | Hermes + Actions | – | ✅ | ✅ | **missing** |
| `X402_PAYMENT_ADDRESS` / `ADMIN_WALLET` | payment + admin wallet config | Vercel + Hermes | ✅ | – | ✅ | synced |
| `GITHUB_PAT_TOKEN` / `GITHUB_WORKFLOW_PAT_TOKEN` | git/gh ops from Hermes | Hermes | – | – | ✅ | present, admin/workflow verified |

## Quick checks

- **Is the live chat wired?** Hit `GET /api/devio-chat/health` on the deploy — it
  reports `{ enabled, ready, providersConfigured, openRouterKeyCount, providerOrder, rateLimitPerMinute }`
  (no secrets). `ready: true` means a cloud provider key is present **in the Vercel
  runtime**. If `ready` is false but the repo secret exists, the key isn't in Vercel.
- **Is verification unblocked?** `npm run contracts:verify` (or the workflow) exits
  immediately without `BASESCAN_API_KEY` — set it in repo secrets (for CI) and the
  store wherever you run verify.

## Notes / gotchas

- The LLM keys are read by the **shared** `lib/llm-router`, so they power two
  different runtimes (Vercel chat + Hermes social engine). Setting them in one
  store only lights up that runtime's feature.
- `GITHUB_TOKEN`/`GH_TOKEN` pointing at the long-lived workflow PAT on Hermes is
  convenient for local `gh`, but it is broader and longer-lived than the ephemeral
  token Actions injects — keep it out of any CI job's inherited env.
