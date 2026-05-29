import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { ok, match, doesNotMatch, equal } from "node:assert/strict";

const files = {
  page: "app/page.tsx",
  globals: "app/globals.css",
  packageJson: "package.json",
  admin: "app/admin/page.tsx",
  adminSocial: "app/admin/social/page.tsx",
};

function assertExists(path: string) {
  ok(existsSync(path), `${path} should exist`);
}

async function read(path: string) {
  assertExists(path);
  return readFile(path, "utf8");
}

function sliceBetween(source: string, start: string, end: string) {
  const startIndex = source.indexOf(start);
  ok(startIndex >= 0, `missing start marker: ${start}`);
  const endIndex = source.indexOf(end, startIndex + start.length);
  ok(endIndex > startIndex, `missing end marker: ${end}`);
  return source.slice(startIndex, endIndex);
}

async function assertHomepageSystemTelemetry() {
  const page = await read(files.page);
  const dataSlice = sliceBetween(
    page,
    "const SYSTEM_TELEMETRY_SIGNALS = [",
    "const LIVE_OPS_HORIZON_LANES = [",
  );
  const renderSlice = sliceBetween(
    page,
    "function SystemTelemetrySection()",
    "function ReceiptsSection()",
  );

  match(
    page,
    /const\s+SYSTEM_TELEMETRY_SIGNALS\s*=\s*\[/,
    "homepage should define deterministic Phase 11 telemetry signals",
  );
  equal(
    (dataSlice.match(/id:\s*"/g) ?? []).length,
    5,
    "Phase 11 should ship five deterministic telemetry signals",
  );
  for (const expected of [
    "social runtime",
    "quality fallback",
    "x402 intel",
    "Base heartbeat",
    "site deploy",
  ]) {
    match(
      dataSlice,
      new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"),
      `missing telemetry signal: ${expected}`,
    );
  }

  match(
    page,
    /function\s+SystemTelemetrySection\s*\(/,
    "homepage should expose a SystemTelemetrySection component",
  );
  match(
    renderSlice,
    /data-phase11-system-telemetry/,
    "Phase 11 section needs a stable browser QA hook",
  );
  match(
    renderSlice,
    /data-system-telemetry-radar/,
    "Phase 11 radar needs a stable browser QA hook",
  );
  match(
    renderSlice,
    /data-system-telemetry-signal=\{signal\.id\}/,
    "each Phase 11 signal needs a stable browser QA hook",
  );
  match(
    renderSlice,
    /data-system-telemetry-ledger/,
    "Phase 11 ledger/readout needs a stable browser QA hook",
  );
  match(
    renderSlice,
    /data-system-telemetry-beam/,
    "Phase 11 should render deterministic visual beam hooks",
  );
  match(
    renderSlice,
    /read-only/i,
    "Phase 11 copy should explicitly describe the section as read-only",
  );
  match(renderSlice, /public-safe/i, "Phase 11 copy should stay public-safe");
  match(
    page,
    /<LiveOpsHorizonSection\s*\/?>[\s\S]*<SystemTelemetrySection\s*\/?>[\s\S]*\/\* ── LATEST SIGNAL CARD ── \*\//,
    "Phase 11 should land after Live Ops Horizon and before latest signal/current mission",
  );

  doesNotMatch(
    dataSlice + renderSlice,
    /Math\.random\(|Date\.now\(|setInterval\(|fetch\(|twitter|xurl|sendTweet|postTweet|wallet action|payment client|transfer\(|useAccount|writeContract/i,
    "Phase 11 section must stay deterministic and side-effect free",
  );
  doesNotMatch(
    dataSlice + renderSlice,
    /<canvas|three|webgl|@react-three/i,
    "Phase 11 should stay native React/CSS, no new WebGL/canvas layer",
  );
}

async function assertCssAndPackage() {
  const globals = await read(files.globals);
  const packageJson = await read(files.packageJson);
  const pkg = JSON.parse(packageJson) as { scripts?: Record<string, string> };

  for (const className of [
    "system-telemetry",
    "system-telemetry__stage",
    "system-telemetry__radar",
    "system-telemetry__beam",
    "system-telemetry__signal",
    "system-telemetry__ledger",
    "system-telemetry__ticker",
  ]) {
    match(
      globals,
      new RegExp(`\\.${className}\\b`),
      `globals.css missing .${className}`,
    );
  }

  match(
    globals,
    /@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)[\s\S]*\.system-telemetry__signal/,
    "Phase 11 hover polish should be scoped to hover-capable pointers",
  );
  match(
    globals,
    /@media\s*\(max-width:\s*767px\)[\s\S]*\.system-telemetry[\s\S]*\.system-telemetry__stage[\s\S]*\.system-telemetry__radar/,
    "Phase 11 mobile layout should explicitly tune section, stage, and radar",
  );
  match(
    globals,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.system-telemetry__beam[\s\S]*\.system-telemetry__signal/,
    "Phase 11 reduced-motion block should stop beam/signal animations",
  );
  ok(
    pkg.scripts?.["test:phase11-system-telemetry"] ===
      "npx tsx scripts/test-phase11-system-telemetry-contract.ts",
    "package.json should expose npm run test:phase11-system-telemetry",
  );
}

async function assertAdminIsolation() {
  const admin = await read(files.admin);
  const adminSocial = await read(files.adminSocial);
  doesNotMatch(
    admin + adminSocial,
    /SystemTelemetry|data-phase11-system-telemetry|system-telemetry/i,
    "Phase 11 homepage cinematic section must not leak into admin routes",
  );
}

async function main() {
  await assertHomepageSystemTelemetry();
  await assertCssAndPackage();
  await assertAdminIsolation();
  console.log("Phase 11 system telemetry contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
