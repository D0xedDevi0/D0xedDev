import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { withSentryConfig } from "@sentry/nextjs";

const repoRoot = dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const adminHostRewrite = {
  type: "host",
  value: "admin\\.d0xeddev\\.com",
};

const adminSubdomainRewrites = [
  {
    source: "/",
    has: [adminHostRewrite],
    destination: "/admin",
  },
  {
    // Preserve real app routes/assets such as /admin, /api, /_next, and static files.
    // Everything else on admin.d0xeddev.com should land in the dashboard instead
    // of serving the public homepage or an error-boundary-only shell.
    source:
      "/:path((?!admin(?:/|$)|api(?:/|$)|_next(?:/|$)|favicon.ico|robots.txt|sitemap.xml).*)",
    has: [adminHostRewrite],
    destination: "/admin",
  },
];

const externalApiRewrites = process.env.NEXT_PUBLIC_API_URL
  ? [
      {
        source: "/api/:path*",
        destination: `${process.env.NEXT_PUBLIC_API_URL}/:path*`,
      },
    ]
  : [];

const nextConfig = {
  reactStrictMode: true,

  turbopack: {
    root: resolve(repoRoot),
  },

  // Route admin.d0xeddev.com directly into the dashboard while keeping Next app
  // routes authoritative by default. Only proxy /api/* when an explicit external
  // API origin is configured for that deployment.
  async rewrites() {
    return {
      beforeFiles: adminSubdomainRewrites,
      afterFiles: externalApiRewrites,
    };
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
