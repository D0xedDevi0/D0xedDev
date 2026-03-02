/**
 * Shared Sentry configuration for Next.js server-side runtimes.
 *
 * Both `sentry.server.config.ts` (Node.js SSR) and `sentry.edge.config.ts`
 * (Edge runtime / middleware) use this shared base.  They must remain as
 * separate files because Next.js loads each one in its own runtime context —
 * they cannot be merged.  Keeping the shared options here prevents drift
 * between the two.
 *
 * NOTE: The client-side config (`sentry.client.config.ts`) uses the
 * `NEXT_PUBLIC_SENTRY_DSN_FRONTEND` env var instead of `SENTRY_DSN_FRONTEND`
 * because browser bundles cannot access private (non-NEXT_PUBLIC_) variables.
 */
export const sharedServerSentryConfig = {
  dsn: process.env.SENTRY_DSN_FRONTEND,
  environment: process.env.NODE_ENV,
  tracesSampleRate: 0.1,
  release: process.env.NEXT_PUBLIC_GIT_COMMIT_SHA || "unknown",
  debug: false,
};
