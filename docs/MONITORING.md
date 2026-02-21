# Monitoring Guide — Sentry + PM2 Plus

This document explains how to set up error tracking and process monitoring for D0xedDev in production.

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
