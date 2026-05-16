import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { withSentryConfig } from "@sentry/nextjs";

const repoRoot = dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  turbopack: {
    root: resolve(repoRoot),
  },

  // API endpoint configuration
  // Keep Next app routes authoritative by default. Only proxy /api/* when an
  // explicit external API origin is configured for that deployment.
  async rewrites() {
    if (!process.env.NEXT_PUBLIC_API_URL) return [];
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.NEXT_PUBLIC_API_URL}/:path*`,
      },
    ];
  },

  // Environment variables exposed to browser
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || "",
  },
};

export default withSentryConfig(nextConfig, {
  // Sentry organization and project (used for source map uploads)
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  // Suppress Sentry build logs when no auth token is available (nothing to upload)
  silent: !process.env.SENTRY_AUTH_TOKEN,
  // Upload source maps to Sentry for readable stack traces
  widenClientFileUpload: true,
  // Tree-shake Sentry logger statements to reduce bundle size
  bundleSizeOptimizations: {
    excludeDebugStatements: true,
  },
});
