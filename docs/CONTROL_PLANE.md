# D0xedDev — Control Plane Map

> Single source of truth for services → repo → credentials → health.
> **NO SECRETS IN THIS FILE OR REPO.** Real creds live in `/opt/data/.secrets/` on the VPS (chmod 600).
> Encrypted env backup: `/opt/data/.secrets/d0xeddev-env-backup.env.enc` + `.key` (AES-256-CBC, PBKDF2 200k).

**Canonical GitHub: github.com/D0xedDevi0** (old BasedNUKEM is dead/404).

## Repositories

| Repo | Visibility | Local path | Role |
|---|---|---|---|
| `D0XEDDEV-private` | private | /opt/data/D0XEDDEV | Main platform: Next.js app, x402 server, social engine, devio-contracts |
| `NEURAL_MESH` | public | /opt/data/NEURAL_MESH | Long-term memory mesh |
| `dejavu-sibyl-memory` | public | /opt/data/sibyl-hackathon | Sibyl hackathon agent (build slug neural-mesh-eea5) |
| `dxlive` | private | /opt/data/dxlive | D0xed VOX live audio pipeline |
| `d0xeddev-contracts` | private | /opt/data/d0xeddev-contracts | Foundry contracts (deps vendored) |
| `D0xedDev` | public | — | Agentic home / landing repo |

## Services & Routing

### Frontend → Vercel
- project `d0-xeddev`, token in `.secrets/vercel-d0xeddev.env`
- deploys from D0XEDDEV-private main

### API / x402 → VPS (this machine)
- public entry: `https://api.d0xeddev.com` → local x402 server
- Hermes ops ingest: `:8787` (/hermes-events, HMAC via HERMES_OUTBOUND_WEBHOOK_SECRET) + `:8788` (/hermes-ops)
- ML model server: `localhost:5050` (/api/scam-score)
- Postgres: `localhost:5432` (db d0xeddev) · Redis: `localhost:6379`

### LLM chain
order: nous → groq → ollama_local → openrouter → ollama → anthropic → xai
(nous = Hermes-4-405B default / Hermes-4-70B social; keys in D0XEDDEV/.env template placeholders → real values only ever in .secrets or process env)

### Live media
- D0xed VOX: /opt/data/dxlive/go_live.py (Janus), Space URL format x.com/i/spaces/{id}
- YouTube: acct codycentar@gmail.com, uploader dxlive/scripts/youtube_post.py

## Credential Registry (names only)

| Secret | File | Used by |
|---|---|---|
| GitHub PAT (D0xedDevi0, full scopes) | .secrets/github-d0xeddev.env | git push/pull, repo admin |
| AgentMail inbox d0xeddev@agentmail.to | .secrets/agentmail.env | agent email |
| Vercel token | .secrets/vercel-d0xeddev.env | frontend deploys |
| Bankr API key | .bankr-api-key | trading/social |
| Base agent wallet key | .secrets/agent-wallet.key | on-chain ops |
| CDP JWT keys | .secrets/cdp-jwt*.pem/.env | Coinbase infra |
| X session cookies | .secrets/x-cookies.json | posting/search |
| YouTube OAuth | .secrets/youtube_client_secret.json | uploads |
| Full env snapshot (encrypted) | .secrets/d0xeddev-env-backup.env.enc | disaster recovery |

## Recovery procedure

1. Clone: `git clone https://github.com/D0xedDevi0/D0XEDDEV-private.git` (+ others as needed)
2. Restore secrets: copy /opt/data/.secrets back (or decrypt backup with .key)
3. Rebuild env: `cp .env.example .env && fill from .secrets refs` (never commit real values)
4. Services: Docker Compose under systemd per docs/DEPLOY.md in D0XEDDEV-private (no PM2 - that path is retired)

## Health checks (brain runs these)
- VPS ingest: curl -s api.d0xeddev.com/hermes-ops/health (or :8788 root)
- Vercel: latest deployment status via vercel CLI/token
- Git sync: each repo `git status -sb` vs origin
