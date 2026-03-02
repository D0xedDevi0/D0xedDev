import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.SENTRY_DSN_FRONTEND,
  environment: process.env.NODE_ENV,
  tracesSampleRate: 0.1,
  release: process.env.NEXT_PUBLIC_GIT_COMMIT_SHA || "unknown",
  debug: false,
});
