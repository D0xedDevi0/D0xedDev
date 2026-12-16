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

const nextConfig = {
  reactStrictMode: true,

  turbopack: {
    root: resolve(repoRoot),
  },

  // Route admin.d0xeddev.com directly into the dashboard while keeping Next app
  // routes authoritative. Do not globally rewrite /api/* through public browser
  // env origins; route handlers own server-to-server x402 routing.
  async rewrites() {
    return {
      beforeFiles: adminSubdomainRewrites,
    };
  },

  // RFC 8288 discovery links on the homepage, mirroring the `Link` header
  // pattern used by provider APIs: an agent that fetches `/` learns where the
  // machine-readable descriptors live without probing well-known paths.
  async headers() {
    return [
      {
        // Baseline security headers on every route (pages, API JSON, assets).
        // CSP here is intentionally the non-breaking subset: it locks down
        // framing/base/plugins without restricting which origins may be loaded,
        // so analytics, fonts, Sentry and inline Next hydration still work.
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
          },
        ],
      },
      {
        source: "/",
        headers: [
          {
            key: "Link",
            value: [
              '</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"',
              '</.well-known/ai-catalog.json>; rel="describedby"; type="application/json"',
              '</llms.txt>; rel="describedby"; type="text/plain"',
            ].join(", "),
          },
        ],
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
