import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath: string) => readFileSync(join(repoRoot, relativePath), "utf8");

const helper = read("app/api/lib/x402-upstream.ts");
const x402Proxy = read("app/api/lib/x402-proxy.ts");
const sponsorshipsRoute = read("app/api/sponsorships/route.ts");
const tradingStatsRoute = read("app/api/trading/stats/route.ts");
const adminDashboardRoute = read("app/api/admin/dashboard/route.ts");
const adminHealthRoute = read("app/api/admin/agents/health/route.ts");
const adminAuditRoute = read("app/api/admin/audit-log/route.ts");

assert.match(
  helper,
  /LOCAL_X402_API_BASE\s*=\s*["']http:\/\/127\.0\.0\.1:4020["']/,
  "x402 upstream helper should default server-to-server calls to the local x402 listener",
);
assert.match(
  helper,
  /trimTrailingSlashes/,
  "x402 upstream helper should normalize configured origins without trailing slashes",
);
assert.match(
  helper,
  /process\.env\.X402_SERVER_URL/,
  "x402 upstream helper should honor the server-only X402_SERVER_URL override",
);
assert.match(
  helper,
  /\?\?\s*LOCAL_X402_API_BASE/,
  "x402 upstream helper must fall back to LOCAL_X402_API_BASE when no server-only override is configured",
);
assert.doesNotMatch(
  helper,
  /NEXT_PUBLIC_(?:X402_SERVER_URL|API_URL)/,
  "server-side x402 route handlers must not inherit public browser API origins that can point at the Next/Vercel host",
);
assert.match(
  helper,
  /export function getX402ApiBase\(\)/,
  "x402 upstream helper should export getX402ApiBase for all Next route proxies",
);

for (const [label, source] of [
  ["x402 proxy", x402Proxy],
  ["sponsorships proxy", sponsorshipsRoute],
  ["trading stats proxy", tradingStatsRoute],
  ["admin dashboard proxy", adminDashboardRoute],
  ["admin health proxy", adminHealthRoute],
  ["admin audit proxy", adminAuditRoute],
] as const) {
  assert.match(
    source,
    /getX402ApiBase\(\)/,
    `${label} should use the shared x402 upstream resolver`,
  );
  assert.doesNotMatch(
    source,
    /https:\/\/(api|admin)\.d0xeddev\.com/,
    `${label} should not hardcode a public D0xedDev host for server-to-server x402 calls`,
  );
}

console.log("x402 upstream routing contract checks passed");
