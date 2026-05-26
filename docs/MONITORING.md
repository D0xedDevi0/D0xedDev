# Monitoring Guide — Observability Stack

This document explains how to set up the complete observability stack for D0xedDev in production,
including error tracking, process health metrics, uptime monitoring, log rotation, and dashboarding.

---

## Quick Reference

```bash
# Run all health checks (local + public endpoints)
npx tsx scripts/health-check.ts

# Local-only health checks (no internet required)
npx tsx scripts/health-check.ts --local

# PM2 process health metrics (structured JSON)
npx tsx scripts/pm2-health-metrics.ts --pretty

# Set up log rotation (run once after installing PM2)
bash scripts/setup-log-rotation.sh

# Check current log rotation config
pm2 conf pm2-logrotate

# Flush all PM2 logs
pm2 flush

# Trigger log rotation immediately
pm2 trigger pm2-logrotate rotate

# View live PM2 process list
pm2 list

# Tail all PM2 logs
pm2 logs --lines 100

# Create a Sentry release manually
GIT_COMMIT_SHA=$(git rev-parse HEAD) bash scripts/deploy-with-sentry.sh
```

---

## 1. Sentry Release Tracking (GitHub Actions)

A dedicated GitHub Actions workflow (`.github/workflows/sentry-release.yml`) automatically creates a
Sentry release tagged with the commit SHA on every push to `main`.

### Required Repository Secrets

Add the following in *Settings → Secrets and variables → Actions*:

| Secret | Description |
|---|---|
| `SENTRY_AUTH_TOKEN` | Sentry internal integration token (needs `project:releases`, `org:read`) |
| `SENTRY_ORG` | Your Sentry organisation slug |
| `SENTRY_PROJECT` | Your Sentry project slug (e.g. `d0xeddev-frontend`) |

Create the auth token at *sentry.io → Settings → Auth Tokens → Create Internal Integration*.

### What Gets Tracked

- **Release version** — the full 40-character commit SHA
- **Associated commits** — Sentry links the release to the commits it contains
- **Environment** — set to `production` by default; override via `workflow_dispatch` input
- **Auto-finalize** — the release is finalized immediately so deploy tracking is instant

### No-op Behaviour

If any of the three secrets are missing the workflow logs a warning and exits with code `0`
(the workflow is marked green). This ensures the CI pipeline is never blocked by absent Sentry config.

### Manual Trigger

```bash
# Trigger via GitHub CLI
gh workflow run sentry-release.yml
```

Or visit *Actions → Sentry — Release Tracking → Run workflow*.

---

---

## Sentry Error Tracking

Sentry captures unhandled exceptions and errors from both the Express backend and the Next.js frontend, giving full stack traces with breadcrumbs and release tracking.

### 1. Create Sentry Projects

1. Sign up or log in at <https://sentry.io>
2. Create two projects:
   - `d0xeddev-backend` — Platform: **Node.js**
   - `d0xeddev-frontend` — Platform: **Next.js**
3. Copy the **DSN** from each project's *Settings → Client Keys (DSN)*

### 2. Configure Environment Variables

Add the following keys to your `.env` file (copy from `.env.example`):

```bash
SENTRY_DSN_BACKEND=https://xxxxx@oXXXX.ingest.sentry.io/XXXXX
SENTRY_DSN_FRONTEND=https://xxxxx@oXXXX.ingest.sentry.io/YYYYY
NEXT_PUBLIC_SENTRY_DSN_FRONTEND=https://xxxxx@oXXXX.ingest.sentry.io/YYYYY
SENTRY_ORG=your-sentry-org-slug
SENTRY_PROJECT=d0xeddev-frontend
SENTRY_AUTH_TOKEN=your-sentry-auth-token
GIT_COMMIT_SHA=$(git rev-parse HEAD)
NEXT_PUBLIC_GIT_COMMIT_SHA=$(git rev-parse HEAD)
```

Create a Sentry auth token at *Settings → Auth Tokens → Create Internal Integration* with the `project:releases` and `org:read` scopes for source-map uploads.

### 3. Backend Integration (`devio-x402-server/index.js`)

Sentry is already integrated:

- **Initialised** at startup with `Sentry.init()`
- **Express integration** via `expressIntegration()` — automatically captures all unhandled route errors
- **Error handler** registered via `Sentry.setupExpressErrorHandler(app)` after all routes
- **User context** — wallet address is attached to each event via a middleware

To manually capture an error with extra context:

```javascript
import * as Sentry from '@sentry/node';

try {
  // risky operation
} catch (error) {
  Sentry.captureException(error, {
    tags: { endpoint: '/api/trading/positions' },
    extra: { someExtra: 'data' },
  });
  throw error; // re-throw so Express returns a 500
}
```

### 4. Frontend Integration (Next.js)

Sentry is configured via three files automatically loaded by Next.js:

| File | Purpose |
|------|---------|
| `sentry.client.config.ts` | Browser bundle initialisation |
| `sentry.server.config.ts` | Node.js SSR initialisation |
| `sentry.edge.config.ts` | Edge runtime initialisation |

`next.config.mjs` is wrapped with `withSentryConfig` to enable source-map uploads on every production build.

The `<ErrorBoundary>` component in `app/layout.tsx` catches React rendering errors, shows a fallback UI, and reports the event to Sentry with the component stack trace.

### 5. Source Maps

Source maps are uploaded automatically during `next build` when `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_PROJECT` are set. This gives human-readable stack traces for minified production code.

### 6. Test Error Capture

Trigger a test error from the backend:

```bash
# On your VPS
curl http://localhost:4020/debug/sentry-test  # returns 500 and logs to Sentry
```

Check the Sentry dashboard to confirm the event arrived.

### 7. Alerts

In the Sentry dashboard, go to **Alerts → Create Alert**:

- **Issue Alert** — notify on first occurrence of a new error
- **Metric Alert** — notify when error rate exceeds a threshold

Add Slack or email integrations under *Settings → Integrations*.

---

## PM2 Plus Process Monitoring

PM2 Plus provides a cloud dashboard for CPU, memory, restart counts, and crash alerts for processes managed by PM2.

### 1. Create a PM2 Plus Account

Sign up at <https://app.pm2.io> (free tier: 1 application).

### 2. Link Your VPS

```bash
# On your VPS (PM2 must already be installed)
pm2 link <PM2_SECRET_KEY> <PM2_PUBLIC_KEY>
```

Replace `<PM2_SECRET_KEY>` and `<PM2_PUBLIC_KEY>` with the keys from your PM2 Plus organization dashboard.

### 3. Verify Connection

```bash
pm2 ls        # processes should appear in PM2 Plus dashboard within a minute
```

### 4. Configure Alerts

In the PM2 Plus dashboard:

- Go to **Notifications**
- Add Slack or email
- Set thresholds for:
  - Process restarts (> 2 per hour)
  - Memory usage (> 400 MB)
  - CPU usage (> 80% sustained)

### 5. Environment Variables

Add to your server `.env`:

```bash
PM2_SECRET_KEY=your_pm2_secret_key
PM2_PUBLIC_KEY=your_pm2_public_key
```

These are only used when running `pm2 link` manually — they do not need to be set in the process environment.

---

## 2. PM2 Health Metrics (`scripts/pm2-health-metrics.ts`)

Queries PM2 programmatically via `pm2 jlist` and emits a structured JSON health report to `stdout`.
Designed to be piped into Grafana, Datadog, or any external metrics collector.

### Usage

```bash
# Run interactively (coloured status printed to stderr, JSON to stdout)
npx tsx scripts/pm2-health-metrics.ts

# Pretty-printed JSON (easier to read)
npx tsx scripts/pm2-health-metrics.ts --pretty

# Pipe JSON to a file or another tool
npx tsx scripts/pm2-health-metrics.ts > /tmp/pm2-metrics.json

# Integration example — POST to a metrics endpoint
npx tsx scripts/pm2-health-metrics.ts | curl -s -X POST https://your-metrics-sink/pm2 \
  -H 'Content-Type: application/json' -d @-
```

### Output Format

```json
{
  "generated_at": "2025-03-08T12:00:00.000Z",
  "pm2_available": true,
  "processes": [
    {
      "name":              "x402-server",
      "pm_id":             0,
      "pid":               12345,
      "status":            "online",
      "memory_mb":         148.5,
      "cpu_pct":           0.3,
      "uptime_seconds":    86400,
      "restarts":          2,
      "unstable_restarts": 0,
      "out_log":           "./logs/pm2/x402-server-out.log",
      "err_log":           "./logs/pm2/x402-server-error.log"
    }
  ],
  "aggregate": {
    "total":           7,
    "online":          7,
    "errored":         0,
    "stopped":         0,
    "total_memory_mb": 512.3
  },
  "system": {
    "disk_usage_pct":      62,
    "available_memory_mb": 1024
  }
}
```

### Exit Codes

| Code | Meaning |
|---|---|
| `0` | All processes online |
| `1` | One or more processes errored |
| `2` | PM2 not available |

### Cron Integration

```bash
# Add to crontab — emit metrics every 5 minutes to a log file
*/5 * * * * cd /data/.openclaw/workspace && npx tsx scripts/pm2-health-metrics.ts >> /var/log/pm2-metrics.jsonl 2>/dev/null
```

---

## 3. Uptime Monitor (GitHub Actions)

A scheduled GitHub Actions workflow (`.github/workflows/uptime-monitor.yml`) hits the public
endpoints every 15 minutes and creates GitHub Issues when a service goes down.

### Monitored Endpoints

| Service | URL |
|---|---|
| x402 API | `https://api.d0xeddev.com/health` |
| Frontend | `https://d0xeddev.com` |

### Alert Issues

When an endpoint fails the workflow:

1. Ensures the `uptime-alert` and `priority:critical` labels exist in the repo
2. Creates a GitHub Issue with:
   - **Title:** `🚨 Uptime Alert: service DOWN — <timestamp>`
   - **Body:** Endpoint table, failure details, and remediation steps
   - **Labels:** `uptime-alert`, `priority:critical`

### Recovery

When all endpoints recover the workflow:

1. Finds the most recent open `uptime-alert` issue
2. Adds a recovery comment with the timestamp and a link to the workflow run
3. Closes the issue as resolved

### Silencing Alerts

To temporarily silence alerts, disable the workflow:

```bash
gh workflow disable uptime-monitor.yml
# Re-enable later:
gh workflow enable uptime-monitor.yml
```

### Customising Endpoints

Edit the `check_endpoint` calls in `.github/workflows/uptime-monitor.yml`:

```yaml
check_endpoint "MyService" "https://myservice.example.com/health"
```

### Manual Trigger

```bash
gh workflow run uptime-monitor.yml
```

### Required Permissions

The workflow uses the default `GITHUB_TOKEN` with `issues: write` permission.
No additional secrets are required.

---

## 4. Health Check Aggregator (`scripts/health-check.ts`)

Hits all local and public health endpoints and outputs a unified pass/fail summary.
Designed to be called from cron, CI pipelines, or the uptime monitor.

### Endpoints Checked

| Scope | Name | URL |
|---|---|---|
| Local | x402-server | `http://localhost:4020/health` |
| Local | ml-server | `http://localhost:5001/health` |
| Local | ml-inference | `http://localhost:5050/health` |
| Public | x402-API | `https://api.d0xeddev.com/health` |
| Public | Frontend | `https://d0xeddev.com` |

### Usage

```bash
# Check all endpoints (local + public)
npx tsx scripts/health-check.ts

# Check only local endpoints
npx tsx scripts/health-check.ts --local

# Check only public endpoints
npx tsx scripts/health-check.ts --public

# JSON output (structured, to stdout)
npx tsx scripts/health-check.ts --json

# Custom timeout (seconds)
npx tsx scripts/health-check.ts --timeout 10
```

### Exit Codes

| Code | Meaning |
|---|---|
| `0` | All checked endpoints healthy |
| `1` | One or more endpoints failed |

### Cron Integration

```bash
# Add to crontab — check health every 5 minutes, log failures
*/5 * * * * cd /data/.openclaw/workspace && npx tsx scripts/health-check.ts --json >> /var/log/health-check.jsonl 2>&1 || echo "HEALTH CHECK FAILED at $(date)" >> /var/log/health-failures.log
```

---

## 5. Log Rotation (`scripts/setup-log-rotation.sh`)

PM2 generates per-process log files in `./logs/pm2/`. Without rotation these grow unboundedly.
The `pm2-logrotate` module handles rotation automatically.

### Setup (run once)

```bash
bash scripts/setup-log-rotation.sh
```

This installs `pm2-logrotate` if not already present and applies the following configuration:

| Setting | Value |
|---|---|
| Max file size | 10 MB |
| Retained rotated files | 10 per process |
| Compression | gzip |
| Rotation schedule | Daily at midnight |
| Worker check interval | 30 seconds |

### Log Locations

| Process | Out log | Error log |
|---|---|---|
| x402-server | `./logs/pm2/x402-server-out.log` | `./logs/pm2/x402-server-error.log` |
| ml-server | `./logs/pm2/ml-server-out.log` | `./logs/pm2/ml-server-error.log` |
| devio-ml-inference | `./logs/pm2/ml-inference-out.log` | `./logs/pm2/ml-inference-error.log` |
| ml-data-pipeline | `./logs/pm2/ml-data-pipeline-out.log` | `./logs/pm2/ml-data-pipeline-error.log` |
| ml-retrain | `./logs/pm2/ml-retrain-out.log` | `./logs/pm2/ml-retrain-error.log` |
| batch-payout-job | `./logs/pm2/batch-payout-out.log` | `./logs/pm2/batch-payout-error.log` |
| anchor-handoff | `./logs/pm2/anchor-out.log` | `./logs/pm2/anchor-error.log` |

### Rotation Management

```bash
# Check current configuration
pm2 conf pm2-logrotate

# Flush all current logs (truncates, does not rotate)
pm2 flush

# Trigger rotation immediately
pm2 trigger pm2-logrotate rotate

# Check rotated files (gzip-compressed, date-stamped)
ls -lh ./logs/pm2/*.gz 2>/dev/null
```

---

## 6. Sentry Error Tracking

Sentry captures unhandled exceptions and errors from both the Express backend and the Next.js frontend, giving full stack traces with breadcrumbs and release tracking.

### 1. Create Sentry Projects

1. Sign up or log in at <https://sentry.io>
2. Create two projects:
   - `d0xeddev-backend` — Platform: **Node.js**
   - `d0xeddev-frontend` — Platform: **Next.js**
3. Copy the **DSN** from each project's *Settings → Client Keys (DSN)*

### 2. Configure Environment Variables

Add the following keys to your `.env` file (copy from `.env.example`):

```bash
SENTRY_DSN_BACKEND=https://xxxxx@oXXXX.ingest.sentry.io/XXXXX
SENTRY_DSN_FRONTEND=https://xxxxx@oXXXX.ingest.sentry.io/YYYYY
NEXT_PUBLIC_SENTRY_DSN_FRONTEND=https://xxxxx@oXXXX.ingest.sentry.io/YYYYY
SENTRY_ORG=your-sentry-org-slug
SENTRY_PROJECT=d0xeddev-frontend
SENTRY_AUTH_TOKEN=your-sentry-auth-token
GIT_COMMIT_SHA=$(git rev-parse HEAD)
NEXT_PUBLIC_GIT_COMMIT_SHA=$(git rev-parse HEAD)
```

Create a Sentry auth token at *Settings → Auth Tokens → Create Internal Integration* with the `project:releases` and `org:read` scopes for source-map uploads.

### 3. Backend Integration (`devio-x402-server/index.js`)

Sentry is already integrated:

- **Initialised** at startup with `Sentry.init()`
- **Express integration** via `expressIntegration()` — automatically captures all unhandled route errors
- **Error handler** registered via `Sentry.setupExpressErrorHandler(app)` after all routes
- **User context** — wallet address is attached to each event via a middleware

To manually capture an error with extra context:

```javascript
import * as Sentry from '@sentry/node';

try {
  // risky operation
} catch (error) {
  Sentry.captureException(error, {
    tags: { endpoint: '/api/trading/positions' },
    extra: { someExtra: 'data' },
  });
  throw error; // re-throw so Express returns a 500
}
```

### 4. Frontend Integration (Next.js)

Sentry is configured via three files automatically loaded by Next.js:

| File | Purpose |
|---|---|
| `sentry.client.config.ts` | Browser bundle initialisation |
| `sentry.server.config.ts` | Node.js SSR initialisation |
| `sentry.edge.config.ts` | Edge runtime initialisation |

`next.config.mjs` is wrapped with `withSentryConfig` to enable source-map uploads on every production build.

The `<ErrorBoundary>` component in `app/layout.tsx` catches React rendering errors, shows a fallback UI, and reports the event to Sentry with the component stack trace.

### 5. Source Maps

Source maps are uploaded automatically during `next build` when `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_PROJECT` are set. This gives human-readable stack traces for minified production code.

### 6. Test Error Capture

Trigger a test error from the backend:

```bash
# On your VPS
curl http://localhost:4020/debug/sentry-test  # returns 500 and logs to Sentry
```

Check the Sentry dashboard to confirm the event arrived.

### 7. Alerts

In the Sentry dashboard, go to **Alerts → Create Alert**:

- **Issue Alert** — notify on first occurrence of a new error
- **Metric Alert** — notify when error rate exceeds a threshold

Add Slack or email integrations under *Settings → Integrations*.

---

## 7. PM2 Plus Process Monitoring

PM2 Plus provides a cloud dashboard for CPU, memory, restart counts, and crash alerts for processes managed by PM2.

### 1. Create a PM2 Plus Account

Sign up at <https://app.pm2.io> (free tier: 1 application).

### 2. Link Your VPS

```bash
# On your VPS (PM2 must already be installed)
pm2 link <PM2_SECRET_KEY> <PM2_PUBLIC_KEY>
```

Replace `<PM2_SECRET_KEY>` and `<PM2_PUBLIC_KEY>` with the keys from your PM2 Plus organization dashboard.

### 3. Verify Connection

```bash
pm2 ls        # processes should appear in PM2 Plus dashboard within a minute
```

### 4. Configure Alerts

In the PM2 Plus dashboard:

- Go to **Notifications**
- Add Slack or email
- Set thresholds for:
  - Process restarts (> 2 per hour)
  - Memory usage (> 400 MB)
  - CPU usage (> 80% sustained)

### 5. Environment Variables

Add to your server `.env`:

```bash
PM2_SECRET_KEY=your_pm2_secret_key
PM2_PUBLIC_KEY=your_pm2_public_key
```

These are only used when running `pm2 link` manually — they do not need to be set in the process environment.

---

## 8. Dashboarding — Recommended Next Steps

| Tool | Use Case | Setup Effort |
|---|---|---|
| **Grafana + Prometheus** | Custom dashboards, alerting, long-term metrics | Medium |
| **Datadog** | Full-stack APM, log management, synthetic monitors | Low (agent install) |
| **Better Uptime** | External uptime checks, status pages | Very low |
| **PM2 Plus** | PM2-specific process metrics and crash alerts | Very low |
| **Sentry** | Error tracking, performance monitoring (already integrated) | Already done |

For a quick Grafana setup, expose the `pm2-health-metrics.ts` output as a Prometheus scrape endpoint
using the `node-prometheus-client` library, or push metrics to Grafana Cloud via the OpenTelemetry HTTP
exporter.

---

## CI/CD Integration

Use `scripts/deploy-with-sentry.sh` to:

1. Set the `GIT_COMMIT_SHA` release in Sentry
2. Build and deploy the Next.js frontend with source maps
3. Notify Sentry of the new release and associated commits

```bash
chmod +x scripts/deploy-with-sentry.sh
./scripts/deploy-with-sentry.sh
```

---

## Security Notes

- **Never commit** real DSN values or auth tokens to source control
- Sentry **does not** capture request bodies by default — wallet keys and JWTs are not sent
- `tracesSampleRate: 0.1` limits performance overhead to 10% of transactions
- Set `SENTRY_DSN_BACKEND` to an empty string to disable Sentry on staging/local without code changes

---

## 9. Phase 29 Monitoring Readiness Guardrail

Phase 29 monitoring readiness is a guardrail lane, not a live-activation lane. The goal is to prove the Datadog/Sentry/PM2/uptime monitoring surface is wired, redacted, and rehearsable before any live social, trading, provider, or on-chain gates move.

### Safety contract

- No live activation, deploys, restarts, migrations, social posts, paid provider calls, uploads, trades, or on-chain writes.
- No `.env` edits and no runtime flag flips.
- No secret values in logs, docs, issues, or PR bodies; report only presence/redacted key summaries.
- Public endpoint probes are read-only HTTP GETs.
- Datadog/Prometheus steps are handoff/checklist items unless explicit admin/provider credentials are approved.

### One-shot command

Run from the repo root:

```bash
bash scripts/monitoring-readiness.sh
```

Strict mode turns missing monitoring credentials into hard failures. Use it on VPS/main after secrets are installed:

```bash
MONITORING_STRICT=true bash scripts/monitoring-readiness.sh
```

The script checks Datadog synthetic workflow wiring, uptime workflow endpoint coverage, redacted monitoring env presence, and public read-only probes for API health, app social status, public social status, and the frontend.

### Datadog synthetics

Current repo contract:

- Workflow: `.github/workflows/datadog-synthetics.yml`
- Action: `DataDog/synthetics-ci-github-action`
- Required GitHub repository secrets: `DD_API_KEY=<Datadog API key>` and `DD_APP_KEY=<Datadog application key>`
- Test selector: `tag:e2e-tests`

Operator checklist:

1. In Datadog, create synthetic API/browser tests for API health, app social status, public homepage, and public social status.
2. Tag every test with `e2e-tests` so the GitHub Action picks it up.
3. Add `DD_API_KEY` and `DD_APP_KEY` to GitHub repository secrets. Do not add them to `.env.example`, PR bodies, docs, or issue comments.
4. Run the workflow manually once and confirm it reports the tagged synthetic tests.
5. Keep failures routed to the incident-response path instead of auto-remediation.

### Prometheus / metrics handoff

Prometheus is a runtime integration handoff for the VPS/container layer. Do not add a scrape target until the runtime owner confirms where metrics are exposed.

Recommended future-safe targets:

- `api.d0xeddev.com/health` as blackbox HTTP availability.
- x402/Express internal health on the VPS network if exposed to Prometheus only.
- Next.js public availability via blackbox HTTP probe.
- Node/process/container metrics through a host exporter or managed provider agent.

Suggested alert labels: `surface=api-health`, `surface=api-social-status`, `surface=public-social-status`, `surface=frontend`, and `severity=warning|critical`.

Keep Prometheus credentials, scrape tokens, and remote-write URLs out of repo docs.

### Sentry and PM2 checks

Sentry is already represented by app config and release-tracking workflow. Monitoring readiness requires only presence checks and release mapping:

- Frontend/server DSN: `SENTRY_DSN_FRONTEND`
- Browser DSN: `NEXT_PUBLIC_SENTRY_DSN_FRONTEND`
- Build/release metadata: `GIT_COMMIT_SHA`, `NEXT_PUBLIC_GIT_COMMIT_SHA`
- PM2 monitoring link keys on VPS only: `PM2_PUBLIC_KEY`, `PM2_SECRET_KEY`

Validation command:

```bash
MONITORING_STRICT=true bash scripts/monitoring-readiness.sh
```

Expected strict-mode result: no missing monitoring credentials and public probes return healthy/degraded-safe JSON where applicable.

### Alert thresholds

Recommended starting thresholds:

- API `/health`: critical after 2 consecutive failures or p95 latency > 5s for 10 minutes.
- API social status: warning if `status=degraded` persists unexpectedly after a release; critical if endpoint is non-2xx.
- Public social status: warning for degraded; critical for non-2xx or malformed JSON.
- Frontend homepage: critical for non-2xx after 2 consecutive checks.
- Datadog synthetic workflow: critical on failed tagged production test.
- Backup guardrail: warning if latest backup is older than 30h; critical if older than 48h.

### Incident response handoff

If monitoring detects a real failure:

1. Use `docs/INCIDENT_RESPONSE.md` first; do not deploy, restart, or flip live gates until the incident class is known.
2. Capture safe evidence: endpoint statuses, workflow run URLs, release SHA, and redacted monitoring status.
3. Classify the failure as source/build, deploy/runtime, endpoint contract, social automation, payment/x402, or security.
4. Patch with a focused regression/contract test, then run lint/build and production smokes after merge.

Monitoring is complete when the guardrail script passes in strict mode on the runtime environment and Datadog tagged synthetics are visible in the workflow. Source readiness can merge before runtime credentials exist; report that distinction clearly.
