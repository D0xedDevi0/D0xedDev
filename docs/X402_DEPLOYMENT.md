# x402 Seller Plane — Deployment & Operations

> **Status: CURRENT (rewritten 2026-11-23).** The Express/x402 service is one half of the
> app-plane container on the VPS. Host bring-up: [DEPLOY.md](DEPLOY.md) · topology + drift
> log: [deployment-architecture.md](deployment-architecture.md) · the other half:
> [DEPLOYMENT.md](DEPLOYMENT.md). The previous body documented a testnet-only flow and a
> hand-run server; the plane now runs inside the deployed container.

## What it is

An Express server (`devio-x402-server/`) that **sells API calls on Base** using x402. An
unpaid request to a priced route answers **402** with payment requirements; the client pays,
then retries carrying `x-payment` / `payment-signature`, which nginx forwards upstream
untouched. Read the codes carefully: `200` = free/healthy, **`402` = healthy and priced**,
`401` = auth required, `404` = not public (or not routed). A priced route that stops
answering 402 is the interesting failure — not an outage of `/health`.

## How it runs

- Container `d0xeddev-app-plane-app-1`, Compose project `d0xeddev-app-plane`, single service
  `app`, image `${APP_IMAGE:?…}` built **locally** by the deployer from `origin/main`.
- Two processes in that one container: `node devio-x402-server/index.js` (`:4020`, this
  plane) and `python3 -m ml.inference.predict` (`:5050`, the ML predictor).
- Ports are published to **loopback only**; the public surface is nginx (below).
- Postgres is shared infrastructure (`postgresql-kivj-postgresql-1`, `127.0.0.1:5432`).
- The runtime dependency set is traced, not guessed: `npm run trace:runtime`
  (`scripts/container/trace-runtime-closure.mjs`). The container does **not** need the repo's
  root Next.js dependency tree.

## Configuration

All values live in the VPS `.env` (never in the repo). Names this plane needs:
`X402_NETWORK`, `X402_SERVER_PORT`, `X402_PAYMENT_ADDRESS` (receives payments),
`ADMIN_WALLET`, `BASE_RPC_URL`, `DATABASE_URL`, `JWT_SECRET`,
`CDP_JWT_API_KEY_NAME` + `CDP_JWT_API_KEY_SECRET` (CDP auth for wallet/balance work),
`ML_MODEL_SERVER_URL`. `.env.example` documents the exact formats (including the CDP key-name
form the server expects); `./scripts/env-check.sh` validates, and the deployer's preflight
refuses to ship a container without the core keys.

## Public surface — the nginx allowlist

`api.d0xeddev.com` bridges **only** what the `$x402_plane_ok` map allows
(`/etc/nginx/sites-enabled/api.d0xeddev.com`), prefix-stripped onto `127.0.0.1:4020`:

- `GET|HEAD /x402-api/health`
- `GET|HEAD /x402-api/api/{hub-data, agent-intel, agents/analytics, agents/directory/premium, collaborations, ml/model-stats, social/analytics, social/generate, tasks, trading/positions, trading/signals, flywheel/stats}`
- `GET|HEAD /x402-api/api/{tasks/count, nukem-list}`
- `POST /x402-api/{api/agents/invoke, api/scam-score, scam-score}`

Everything else — including `/x402-api/admin/*` and `/debug/jwt` on the Express side —
returns **404 by design**. The Next.js app on Vercel proxies premium calls through its route
handlers, so a route that works locally but 503s on the website is almost always missing from
this map.

## Endpoint map (what the plane serves on `:4020`)

`health` · `hub-data`, `hub/stats`, `agent-card`, `agent-intel` · `agents`, `agents/:id`
(`/profile`, `/earnings`, `/messages`, `/messages/count`, `/social`), `agents/analytics`,
`agents/directory/premium`, `agents/invoke`, `agents/status` · `pay`, `pricing/*endpoint`,
`revenue` · `nukem-list`, `nukem-scan`, `nukem-report`, `nukem-appeal`,
`nukem-submissions[/:id[/status]]`, `nukem-verify/:id`, `nukem-remove/:id` · `social/status`,
`social/generate`, `social/kill`, `social/revive`, `social/analytics` · `trading/positions`,
`trading/signals`, `trading/stats`, `trading/kill-switch` · `tasks[/:id]` · `learn/quests`,
`learn/tools`, `learn/stats` · `ml/model-stats` · `governance/stats`, `staking/stats`,
`staking/position`, `sponsorships`, `marketplace`, `messages`, `collaborations`,
`collaborate`, `showcase`, `eth-skills[/:topic]`, `flywheel/stats`, `contract-registry`,
`scam-score`.

Routes under `admin` require wallet authentication (`401` unauthenticated) and are never
bridged publicly.

## Deploying a change

Push to `main`; the 10-minute timer builds and rolls the container ([DEPLOY.md §2](DEPLOY.md)).
Two traps worth repeating: a lockfile regenerated with a newer npm than the image's
(`node:20-bookworm-slim` ships npm 10.8.2) makes `npm ci` fail with `Missing: … from lock
file`, and a red deploy guard aborts the run before anything is built — both leave the
previous image serving, which is the intent.

## Verifying a deploy

```bash
curl -s -o /dev/null -w '%{http_code}\n' localhost:4020/health                 # 200
curl -s -o /dev/null -w '%{http_code}\n' localhost:5050/health                 # 200 (ML, same container)
curl -s -o /dev/null -w '%{http_code}\n' localhost:4020/api/agents/analytics   # 402 = priced and healthy
curl -s -o /dev/null -w '%{http_code}\n' localhost:4020/admin/dashboard        # 401 = auth enforced
docker logs --since 15m d0xeddev-app-plane-app-1 2>&1 | grep -icE 'cannot find module|MODULE_NOT_FOUND'   # must be 0
curl -s -o /dev/null -w '%{http_code}\n' https://api.d0xeddev.com/x402-api/health            # 200 through nginx
curl -s -o /dev/null -w '%{http_code}\n' https://api.d0xeddev.com/x402-api/admin/dashboard   # 404 = allowlist working
```

## Monitoring revenue and usage

The plane exposes `revenue` and an authenticated admin surface (`admin/dashboard`,
`admin/audit-log`, `admin/social/metrics`, `admin/tasks`, `admin/agents/health`);
`AUDIT_LOG_LEVEL` controls audit verbosity. For request-level detail read the container log:
`docker logs --tail 100 d0xeddev-app-plane-app-1`.

## Testing payments

Set `X402_NETWORK` for the target chain, request a priced route and read the 402 body — it
carries the accepted payment requirements; then repeat the request with the payment header
your client produces. Never test live payments from a key you would not risk, and keep the
trading signer out of this plane entirely.

## Troubleshooting

| Symptom | Cause | Action |
| --- | --- | --- |
| 503 on the website, 200 on `:4020` locally | path missing from the nginx allowlist | add it to `$x402_plane_ok`, `nginx -t`, reload |
| 404 for a route that works locally | allowlisted? or admin/debug (intended) | same as above when it should be public |
| 402 where you expected 200 | pricing working as designed | the client pays, not an error |
| `cannot find module` in the log | image missing a dependency (prune went too far) | rebuild; `/health` will still say 200 |
| Deployment never moves | decision ran on a stale signal | compare the deployed marker with `origin/main` |
