import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";

async function assertAdminSubdomainRoutesToAdminDashboard() {
  const nextConfig = await readFile("next.config.mjs", "utf-8");
  const proxy = await readFile("proxy.ts", "utf-8");

  assert.match(
    nextConfig,
    /value:\s*["']admin\\\\\.d0xeddev\\\\\.com["']/,
    "admin.d0xeddev.com host rewrite must be explicitly scoped by host",
  );
  assert.match(
    nextConfig,
    /beforeFiles:\s*adminSubdomainRewrites/,
    "admin subdomain rewrites should run before normal file routing",
  );
  assert.match(
    nextConfig,
    /source:\s*["']\/["']/,
    "admin subdomain root must route to the dashboard",
  );
  assert.match(
    nextConfig,
    /source:[\s\S]*["']\/:path\(\(\?!admin/,
    "admin subdomain rewrite should preserve /admin and route other safe paths to dashboard",
  );
  assert.match(
    nextConfig,
    /destination:\s*["']\/admin["']/,
    "admin.d0xeddev.com root and unknown paths should render the admin dashboard",
  );
  assert.match(
    proxy,
    /ADMIN_HOST\s*=\s*["']admin\.d0xeddev\.com["']/,
    "middleware should pin the production admin host explicitly",
  );
  assert.match(
    proxy,
    /NextResponse\.rewrite\(new URL\(["']\/admin["'],\s*request\.url\)\)/,
    "middleware should force admin.d0xeddev.com root and unknown paths to /admin before stale static routing can win",
  );
  assert.match(
    proxy,
    /isPreservedAdminPath/,
    "middleware should preserve /admin, /api, /_next, and static asset paths on the admin host",
  );
  assert.doesNotMatch(
    nextConfig,
    /source:\s*["']\/api\/:path\*["'][\s\S]*destination:\s*`\$\{process\.env\.NEXT_PUBLIC_API_URL\}/,
    "Next rewrites must not globally proxy /api/* through the browser-facing NEXT_PUBLIC_API_URL",
  );
}

async function assertNavHasReadableCommandMenu() {
  const nav = await readFile("app/components/NavBar.tsx", "utf-8");
  const constants = await readFile("app/lib/constants.ts", "utf-8");

  assert.match(
    nav,
    /Command menu/i,
    "NavBar should expose a custom command menu/dropdown",
  );
  assert.match(
    nav,
    /menuGroups\.map/i,
    "NavBar should render grouped dropdown links",
  );
  assert.match(
    nav,
    /D0xed\s*<span>\s*Dev/i,
    "brand title should keep custom D0xed Dev split styling",
  );
  assert.match(
    nav,
    /width=\{48\}|w-12/i,
    "main logo should be larger than the old 32px mark",
  );
  assert.match(
    nav,
    /text-\[22px\]|text-2xl/i,
    "brand title should be larger and more prominent",
  );
  assert.match(
    nav,
    /cyan-300|from-cyan-200/i,
    "brand/header accent should include cyan for readability",
  );
  assert.match(
    nav,
    /aria-expanded=\{menuOpen\}/,
    "dropdown trigger must expose expanded state",
  );
  assert.match(
    nav,
    /aria-haspopup=["']dialog["']/,
    "command menu trigger should advertise dialog semantics instead of ARIA menu semantics",
  );
  assert.match(
    nav,
    /role=["']dialog["']/,
    "command menu panel should use dialog semantics because it contains search and grouped layout content",
  );
  assert.match(
    nav,
    /aria-labelledby=["']d0xed-command-menu-title["']/,
    "command menu dialog should be labelled by its visible title",
  );
  assert.doesNotMatch(
    nav,
    /role=["']menu["']|role=["']menuitem["']/,
    "command menu should not use ARIA menu/menuitem roles for mixed dialog content",
  );
  assert.match(
    nav,
    /fixed left-3 right-3 top-\[82px\]/,
    "command menu should be viewport-anchored near the top on mobile so it cannot clip off-screen",
  );
  assert.match(
    nav,
    /sm:max-h-\[min\(720px,calc\(100vh-116px\)\)\]/,
    "command menu should clamp desktop height to the viewport instead of overflowing below the fold",
  );
  assert.match(
    nav,
    /if \(!menuOpen\) return;/,
    "command menu outside-click listener should attach only after menu opens so the opening pointer event cannot immediately close it",
  );
  assert.match(
    nav,
    /\[menuOpen\]/,
    "command menu outside-click listener should react to open state changes",
  );
  assert.doesNotMatch(
    nav,
    /absolute right-0 top-\[calc\(100%\+14px\)\]/,
    "command menu should not be anchored to a narrow right-edge wrapper",
  );
  assert.match(
    constants,
    /group:\s*["']Core["']/,
    "nav links should be grouped for a usable app menu",
  );
  assert.match(
    constants,
    /proof:\s*["']Receipts over promises["']/,
    "nav links should embed structural proof cues near conversion routes",
  );
  assert.match(
    constants,
    /group:\s*["']Builder["']/,
    "nav links should include builder/product group metadata",
  );
}

async function assertAdminCopyUsesCyanWhiteReadableText() {
  const admin = await readFile("app/admin/page.tsx", "utf-8");
  const globals = await readFile("app/globals.css", "utf-8");

  assert.doesNotMatch(
    admin,
    /text-gray-600|text-purple-400|text-\[#0000ff\]/,
    "admin page should not use low-contrast gray-600/purple/electric-blue small text",
  );
  assert.match(
    admin,
    /admin-readable-muted/,
    "admin muted copy should use readable cyan/white utility classes",
  );
  assert.match(
    admin,
    /admin-code-accent/,
    "admin code/signature snippets should use cyan/white utility classes",
  );
  assert.match(
    admin,
    /admin-panel/,
    "admin sections should use crisp reusable panel styling",
  );
  assert.match(
    globals,
    /\.admin-readable-muted/,
    "readable admin muted text utility must exist",
  );
  assert.match(
    globals,
    /\.admin-code-accent/,
    "readable admin code accent utility must exist",
  );
  assert.match(
    globals,
    /\.d0xed-brand-title/,
    "custom digital D0xed Dev brand title class must exist",
  );
  assert.match(
    globals,
    /html,\s*\n\s*body\s*{[\s\S]*margin:\s*0;[\s\S]*overflow-x:\s*clip;/,
    "global CSS should reset browser body margin and prevent fixed nav/menu overflow",
  );
}

async function assertCommandMenuSupportsKnownIntentSearch() {
  const nav = await readFile("app/components/NavBar.tsx", "utf-8");

  assert.match(
    nav,
    /searchQuery/i,
    "command menu should include local route search/filter state",
  );
  assert.match(
    nav,
    /filteredMenuGroups/i,
    "command menu should filter grouped routes by search intent",
  );
  assert.match(
    nav,
    /placeholder=\"Search routes/i,
    "command menu should expose a visible search input with plain-language placeholder",
  );
}

async function assertAdminRuntimeFallbacksAreOperatorReadable() {
  const admin = await readFile("app/admin/page.tsx", "utf-8");
  const dashboardRoute = await readFile("app/api/admin/dashboard/route.ts", "utf-8");
  const healthRoute = await readFile(
    "app/api/admin/agents/health/route.ts",
    "utf-8",
  );
  const auditRoute = await readFile("app/api/admin/audit-log/route.ts", "utf-8");

  assert.match(
    admin,
    /RuntimeStatusCard/,
    "admin page should include a visible runtime status card for root/API triage",
  );
  assert.match(
    admin,
    /x402 backend unreachable/i,
    "admin page should explain x402 reachability failures without looking broken",
  );
  assert.match(
    admin,
    /Admin shell online/i,
    "admin page should distinguish the working dashboard shell from backend data readiness",
  );
  for (const [label, source] of [
    ["dashboard", dashboardRoute],
    ["health", healthRoute],
    ["audit", auditRoute],
  ] as const) {
    assert.match(
      source,
      /getX402ApiBase\(\)/,
      `${label} admin API route should use the shared x402 upstream resolver`,
    );
    assert.doesNotMatch(
      source,
      /https:\/\/(api|admin)\.d0xeddev\.com/,
      `${label} admin API route should not hardcode public D0xedDev hosts for server-to-server x402 calls`,
    );
    assert.match(
      source,
      /adminRuntimeUnavailableResponse/,
      `${label} admin API route should use the shared operator-readable x402 fallback response`,
    );
  }
}

async function main() {
  await assertAdminSubdomainRoutesToAdminDashboard();
  await assertNavHasReadableCommandMenu();
  await assertAdminCopyUsesCyanWhiteReadableText();
  await assertCommandMenuSupportsKnownIntentSearch();
  await assertAdminRuntimeFallbacksAreOperatorReadable();
  console.log("admin dashboard UX contract checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
