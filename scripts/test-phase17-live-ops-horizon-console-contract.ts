import { readFile } from "node:fs/promises";
import { ok, match, doesNotMatch, equal } from "node:assert/strict";

const pagePath = "app/page.tsx";
const cssPath = "app/globals.css";
const pkgPath = "package.json";
const adminPaths = ["app/admin/page.tsx", "app/admin/social/page.tsx"];

function sliceBetween(source: string, start: string, end: string) {
  const from = source.indexOf(start);
  ok(from >= 0, `missing start marker ${start}`);
  const to = source.indexOf(end, from + start.length);
  ok(to > from, `missing end marker ${end}`);
  return source.slice(from, to);
}

async function main() {
  const [page, css, pkgText, ...admins] = await Promise.all([
    readFile(pagePath, "utf8"),
    readFile(cssPath, "utf8"),
    readFile(pkgPath, "utf8"),
    ...adminPaths.map((path) => readFile(path, "utf8")),
  ]);
  const pkg = JSON.parse(pkgText);

  // Phase 17 contract assertions
  match(
    page,
    /data-phase17-live-ops-horizon-console/,
    "missing Phase 17 console section marker",
  );

  match(
    page,
    /const LIVE_OPS_HORIZON_CONSOLE_METRICS = \[/,
    "missing deterministic live ops metrics data",
  );

  const dataSlice = sliceBetween(
    page,
    "const LIVE_OPS_HORIZON_CONSOLE_METRICS = [",
    "const AGENT_REPUTATION_GRID = [",
  );

  const metricIds = [...dataSlice.matchAll(/id: "([^"]+)"/g)].map((m) => m[1]);
  equal(metricIds.length, 3, "Phase 17 console must expose exactly 3 metrics");

  // No admin leakage
  admins.forEach((adminContent, i) => {
    doesNotMatch(
      adminContent,
      /phase17|live-ops-horizon-console/i,
      `admin file ${adminPaths[i]} must not contain Phase 17 console code`,
    );
  });

  // CSS guardrails
  match(css, /\.live-ops-horizon-console/, "missing console CSS class");
  doesNotMatch(
    css,
    /@media.*prefers-reduced-motion.*no-preference/,
    "reduced motion must be respected",
  );

  console.log("✅ Phase 17 Live Ops Horizon Console RED contract passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
