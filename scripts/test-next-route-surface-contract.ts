import { existsSync, readFileSync } from "fs";
import path from "path";

const repoRoot = process.cwd();

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function assertRoute(pathname: string, message = `${pathname} route should exist`) {
  const routePath = path.join(repoRoot, "app", ...pathname.split("/").filter(Boolean), "page.tsx");
  assert(existsSync(routePath), `${message}: missing ${path.relative(repoRoot, routePath)}`);
}

function assertApiRoute(pathname: string, message = `${pathname} API route should exist`) {
  const segments = pathname
    .replace(/^\/api\/?/, "")
    .split("/")
    .filter(Boolean)
    .map((segment) => (segment.startsWith(":") ? `[${segment.slice(1)}]` : segment));
  const routePath = path.join(repoRoot, "app", "api", ...segments, "route.ts");
  assert(existsSync(routePath), `${message}: missing ${path.relative(repoRoot, routePath)}`);
}

assertRoute("/admin/social", "Command menu social-ops entry should target the existing social operator page");

const constantsSource = readFileSync(path.join(repoRoot, "app/lib/constants.ts"), "utf8");
assert(
  constantsSource.includes('href: "/admin/social"') && constantsSource.includes('label: "Social Ops"'),
  "Command menu should label /admin/social as Social Ops so users do not expect a standalone /ops route",
);
assert(
  !constantsSource.includes('href: "/ops"'),
  "Command menu should not advertise missing standalone /ops route",
);

for (const endpoint of [
  "/api/social/analytics",
  "/api/social/generate",
  "/api/agents/directory/premium",
  "/api/agents/invoke",
  "/api/agents/analytics",
  "/api/collaborations",
  "/api/ml/model-stats",
]) {
  assertApiRoute(endpoint, `x402 catalog endpoint ${endpoint} should have a matching Next route handler`);
}

console.log("✅ Next route surface contract passed");
