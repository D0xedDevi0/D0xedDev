# D0xedDev Agent Hub — Deployment Guide (Vercel + VPS)

> **Status: CURRENT (rewritten 2026-11-23).** This is the from-scratch / fork walkthrough.
> The operational entry point for this host is [DEPLOY.md](DEPLOY.md); the verified
> topology, LIVE/SUPERSEDED/DEAD path inventory and drift log are in
> [deployment-architecture.md](deployment-architecture.md). The previous body mixed a PM2
> flow with hand-run server commands that no longer apply; git history keeps it.

## 🌐 Domain layout (verified by DNS + response headers)

| Host | Serves | Hosted by |
| --- | --- | --- |
| `d0xeddev.com` | `307 → https://www.d0xeddev.com/` | Vercel (redirect) |
| `www.d0xeddev.com` | the Next.js UI | Vercel |
| `api.d0xeddev.com` | mesh/brain (`127.0.0.1:4021`) and the x402 seller plane under `/x402-api/` (`127.0.0.1:4020`) | this VPS |
| `admin.d0xeddev.com` | admin UI | this VPS |
| `mesh.d0xeddev.com` | mesh/brain API | this VPS |

The VPS has **no public IP of its own** — every public byte goes through nginx on that box,
and app ports are bound to `127.0.0.1` only. A port nothing proxies is unreachable no matter
how healthy the process behind it is.

## 📦 Part 1 — frontend (Vercel)

1. Import the repo in Vercel: framework **Next.js**, root directory = repo root. Vercel builds
   `main` on every push; there is no separate frontend deploy step.
2. Environment variables (Vercel → Settings → Environment Variables) — the `NEXT_PUBLIC_*` set
   documented in `.env.example`, notably `NEXT_PUBLIC_X402_SERVER_URL`
   (`https://api.d0xeddev.com/x402-api`), `NEXT_PUBLIC_CHAIN_ID`, `NEXT_PUBLIC_HUB_NAME`,
   the `NEXT_PUBLIC_DEVIO_*` token addresses and `NEXT_PUBLIC_SENTRY_DSN_FRONTEND`.
3. Domains: attach `d0xeddev.com` and `www.d0xeddev.com`. The apex→`www` redirect (307) is
   expected — `www` is canonical.
4. ⚠️ **Never** put a signer key or the trading wallet private key in Vercel. The frontend
   proxies premium routes to the VPS through its route handlers; that is why every proxied
   path must also be present in the VPS nginx allowlist (Part 2).

## 🔧 Part 2 — API plane (VPS, Docker Compose)

Bring the host up as described in [DEPLOY.md §4](DEPLOY.md) (Docker, the checkout, the deploy
key, `.env`, the systemd units), then note how this half differs:

- Compose project `d0xeddev-app-plane`, single service `app`, container
  `d0xeddev-app-plane-app-1`, image `${APP_IMAGE:?…}` — **built locally, never pushed to a
  registry**, so rollback is a rebuild (or a kept local tag), never a `docker pull`.
- Ports published to loopback only: `4020` (Express/x402 seller plane) and `5050`
  (the ML inference predictor, same container, system `python3`).
- Postgres is shared infrastructure, not part of this project:
  `postgresql-kivj-postgresql-1` on `127.0.0.1:5432`. Give each new service its own role and
  database rather than reusing the site's.
- nginx bridges a **deliberate allowlist** to `:4020` (`/x402-api/…`, see
  [X402_DEPLOYMENT.md](X402_DEPLOYMENT.md)); `/admin/*` and `/debug/jwt` stay private and
  answer 404 from outside.
- Deploys are automatic (`d0xeddev-auto-deploy.timer`, every 10 min). Nothing here needs a
  manual release step.

## 🧪 Testing

```bash
npm run test:deploy-guards                     # the deploy gate + compose env merge
npx tsx scripts/test-trading-readiness-env-bridge.ts          # trading live-readiness contract
docker logs --since 15m d0xeddev-app-plane-app-1 2>&1 | grep -icE 'cannot find module|MODULE_NOT_FOUND'   # 0
```

A success response is not proof of a deploy: read the image tag (`docker ps`) **and** the
deployed marker (`/root/deploy-preserve/last-deployed-sha`).

## 🔄 Updates & redeployment

Push to `main`. The timer picks it up within 10 minutes; docs-only commits sync the checkout
and skip the rebuild by design. To force a run now:

```bash
systemctl start --no-block d0xeddev-auto-deploy.service
```

Rollback procedure: [DEPLOY.md §3](DEPLOY.md).

## 🔐 Security checklist

- SSH: password authentication **off**, root key-only, `ufw` active (verified on this host).
- Only loopback-bound app ports; public surface = nginx allowlist + mesh/Brain routes.
- `/admin/*` requires wallet auth; unauthenticated calls answer 401, and the same paths are
  404 from outside on purpose. Do not "simplify" that to a blanket proxy.
- Trading ships in `TRADING_DRY_RUN=true` + `TRADING_KILL_SWITCH=true`; live requires the
  readiness report to say `overallReady=true` ([DEPLOY.md §6](DEPLOY.md)).
- Secrets live only in the VPS `.env` (0600) and Vercel's env store — never in the repo.

## 📊 Monitoring

- Deploy activity: `/var/log/d0xeddev-auto-deploy.log`, `systemctl list-timers d0xeddev-auto-deploy.timer`.
- Health: `localhost:4020/health`, `localhost:5050/health`, `https://api.d0xeddev.com/x402-api/health`.
- The Next dashboard runs on `127.0.0.1:3000` (`d0xeddev-dashboard.service`) behind nginx; the
  social/mention lane is `d0xeddev-social-listener.service`.
- Module-resolution errors in the container log are the early warning that a pruned image is
  missing a dependency — `/health` will still answer 200.

## 🌍 Other domains

`mesh.d0xeddev.com` (mesh/Brain API) and `admin.d0xeddev.com` (admin UI) are served from the
VPS. `d0xeddev.xyz` has its own nginx site on this host and is **not** production.

## 🚀 Next steps

- [deployment-architecture.md](deployment-architecture.md) — path inventory + drift log
- [ops/README.md](ops/README.md) — the deployer mirror and its hash
- [RATE_LIMITING.md](RATE_LIMITING.md), [operations/trading-live-readiness-gates.md](operations/trading-live-readiness-gates.md)
- [X402_DEPLOYMENT.md](X402_DEPLOYMENT.md) — the x402 seller plane in detail
