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

async function assertHomepageLiveOpsHorizon() {
  const page = await read(files.page);
  const sectionSlice = sliceBetween(
    page,
    "const LIVE_OPS_HORIZON_PROOF = [",
    "const LIVE_OPS_HORIZON_LANES = [",
  );
  const renderSlice = sliceBetween(
    page,
    "function LiveOpsHorizonSection()",
    "function SystemTelemetrySection()",
  );

  match(
    page,
    /const\s+LIVE_OPS_HORIZON_PROOF\s*=\s*\[/,
    "homepage should define deterministic verified live-ops proof data",
  );
  equal(
    (sectionSlice.match(/id:\s*"/g) ?? []).length,
    5,
    "Phase 10 should ship five deterministic verified proof cards",
  );
  for (const expected of [
    "24/24 verified",
    "382 impressions",
    "20 likes",
    "24 live learning entries",
    "0 non-benign errors",
    "learning.status=live",
  ]) {
    match(
      sectionSlice + renderSlice,
      new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
      `missing live ops proof: ${expected}`,
    );
  }

  match(
    page,
    /function\s+LiveOpsHorizonSection\s*\(/,
    "homepage should expose a LiveOpsHorizonSection component",
  );
  match(
    renderSlice,
    /data-phase10-live-ops-horizon/,
    "Phase 10 section needs a stable browser QA hook",
  );
  match(
    renderSlice,
    /data-live-ops-horizon-stage/,
    "Phase 10 stage needs a stable browser QA hook",
  );
  match(
    renderSlice,
    /data-live-ops-horizon-proof=\{proof\.id\}/,
    "each verified proof card needs a stable browser QA hook",
  );
  match(
    renderSlice,
    /data-live-ops-horizon-console/,
    "Phase 10 console/readout needs a stable browser QA hook",
  );
  match(
    renderSlice,
    /data-live-ops-horizon-metric/,
    "Phase 10 metrics need stable browser QA hooks",
  );
  match(
    renderSlice,
    /data-live-ops-horizon-lane=\{lane\.id\}/,
    "Phase 10 next-lane cards need stable browser QA hooks",
  );
  match(
    renderSlice,
    /sideEffects=false/,
    "Phase 10 copy should keep the public section explicitly review-first/no side effects",
  );
  match(
    renderSlice,
    /no posting clients, no signing clients, no private runtime data/i,
    "Phase 10 copy should say no posting/signing/private runtime data",
  );
  match(
    page,
    /<AgentCollabOrbitSection\s*\/?>[\s\S]*<LiveOpsHorizonSection\s*\/?>[\s\S]*<SystemTelemetrySection\s*\/?>/,
    "Phase 10 should land after agent collaboration orbit and before system telemetry",
  );

  doesNotMatch(
    sectionSlice + renderSlice,
    /Math\.random\(|Date\.now\(|setInterval\(|fetch\(|twitter|xurl|sendTweet|postTweet|wallet action|payment client|transfer\(|useAccount|writeContract|posted-tweets\.json|performance-memory\.json/i,
    "Phase 10 section must stay deterministic, side-effect free, and avoid runtime JSON imports",
  );
  doesNotMatch(
    sectionSlice + renderSlice,
    /<canvas|three|webgl|@react-three/i,
    "Phase 10 should stay native React/CSS, no new WebGL/canvas layer",
  );
}

async function assertCssAndPackage() {
  const globals = await read(files.globals);
  const packageJson = await read(files.packageJson);
  const pkg = JSON.parse(packageJson) as { scripts?: Record<string, string> };

  for (const className of [
    "live-ops-horizon",
    "live-ops-horizon__stage",
    "live-ops-horizon__rail",
    "live-ops-horizon__proof-grid",
    "live-ops-horizon__proof-card",
    "live-ops-horizon__console",
    "live-ops-horizon__metrics",
    "live-ops-horizon__lane-grid",
    "live-ops-horizon__lane",
  ]) {
    match(
      globals,
      new RegExp(`\\.${className}\\b`),
      `globals.css missing .${className}`,
    );
  }

  match(
    globals,
    /@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)[\s\S]*\.live-ops-horizon__proof-card[\s\S]*\.live-ops-horizon__lane/,
    "Phase 10 hover polish should be scoped to hover-capable pointers",
  );
  match(
    globals,
    /@media\s*\(max-width:\s*767px\)[\s\S]*\.live-ops-horizon[\s\S]*\.live-ops-horizon__stage[\s\S]*\.live-ops-horizon__rail/,
    "Phase 10 mobile layout should explicitly tune section, stage, and rail",
  );
  match(
    globals,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.live-ops-horizon__rail[\s\S]*\.live-ops-horizon__proof-card[\s\S]*\.live-ops-horizon__lane/,
    "Phase 10 reduced-motion block should stop rail/proof/lane animations",
  );
  ok(
    pkg.scripts?.["test:phase10-live-ops-horizon"] ===
      "npx tsx scripts/test-phase10-live-ops-horizon-contract.ts",
    "package.json should expose npm run test:phase10-live-ops-horizon",
  );
}

async function assertAdminIsolation() {
  const admin = await read(files.admin);
  const adminSocial = await read(files.adminSocial);
  doesNotMatch(
    admin + adminSocial,
    /LiveOpsHorizon|data-phase10-live-ops-horizon|live-ops-horizon/i,
    "Phase 10 homepage cinematic section must not leak into admin routes",
  );
}

async function main() {
  await assertHomepageLiveOpsHorizon();
  await assertCssAndPackage();
  await assertAdminIsolation();
  console.log("Phase 10 live ops horizon contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
