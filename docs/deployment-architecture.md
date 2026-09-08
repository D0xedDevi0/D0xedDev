# Deployment Architecture (2026-09)

This project auto-deploys from **two independent mechanisms** — both keyed to
pushes on `main` in `D0xedDevi0/D0XEDDEV-private`.

## 1. VPS-native auto-deployer (systemd timer) — PRODUCTION PATH

The primary deploy path does **not** use GitHub Actions. A systemd timer on the
VPS (hostinger, `root@72.61.126.246`) fires every 10 minutes:

- Unit: `d0xeddev-auto-deploy.timer` / `d0xeddev-auto-deploy.service`
- Script: `/root/scripts/d0xeddev-auto-deploy.sh`
- Log: `/var/log/d0xeddev-auto-deploy.log`
- Deploy key: `/root/.ssh/github_deploy_v2` (reads `D0xedDevi0/D0XEDDEV-private`)

Flow per run: fetch `origin/main` → compare SHA → if changed:
1. Preserve VPS-local runtime artifacts (`.env`, `config-patched.js`, social data)
2. `git reset --hard` + `git clean` the shared checkout
   (`/root/.hermes/docker-data/D0XEDDEV`)
3. Preflight-check `.env` for required keys
4. `docker build` the app image (tag `ghcr.io/d0xeddevi0/d0xeddev-app:<sha>`)
5. Deploy the docker **app-plane** (x402/ML, ports 4020/5050) via
   `scripts/deploy-compose.sh`
6. Rebuild + restart the **systemd Next dashboard** on `:3000`
   (`d0xeddev-dashboard.service`) — serves admin.d0xeddev.com + api `/paraswarm-ui`.
   This step is NON-FATAL: a dashboard build failure logs a WARN but does not
   roll back the docker deploy.

## 2. GitHub Actions (legacy / CI only)

- `deploy-vps.yml` is **legacy** — superseded by the VPS-native timer. It has no
  repo secrets and does not run.
- `ci.yml` and the other `*.yml` workflows are CI/checks (lint, typecheck, tests,
  security, sentry). They do not deploy.

## Notes
- The GitHub repo intentionally has **no Actions secrets** for deploy — the VPS
  deployer authenticates with its own SSH key, not repo secrets.
- Committing to `main` and pushing triggers the next 10-min timer tick. There is
  no way to trigger it instantly except waiting for the timer or running
  `/root/scripts/d0xeddev-auto-deploy.sh` manually as root.
- Contract artifacts and runtime state are gitignored; builds regenerate them.
