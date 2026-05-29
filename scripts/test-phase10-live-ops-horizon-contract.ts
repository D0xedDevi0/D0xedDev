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
    "const LIVE_OPS_HORIZON_LANES = [",
    "const OPS_LANES = [",
  );
  const renderSlice = sliceBetween(
    page,
    "function LiveOpsHorizonSection()",
    "function ReceiptsSection()",
  );

  match(
    page,
    /const\s+LIVE_OPS_HORIZON_LANES\s*=\s*\[/,
    "homepage should define deterministic Phase 10 live ops horizon lanes",
  );
  equal(
    (sectionSlice.match(/id:\s*"/g) ?? []).length,
    4,
    "Phase 10 should ship four deterministic live ops horizon lanes",
  );
  for (const expected of [
    "24h proof",
    "Quality doctor",
    "Bounded expansion",
    "Website velocity",
  ]) {
    match(
      sectionSlice,
      new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
      `missing live ops horizon lane: ${expected}`,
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
    /data-live-ops-horizon-lane=\{lane\.id\}/,
    "each Phase 10 lane needs a stable browser QA hook",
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
    /sideEffects=false/,
    "Phase 10 copy should keep the public section explicitly review-first/no side effects",
  );
  match(
    renderSlice,
    /review-first/i,
    "Phase 10 copy should reinforce review-first safety posture",
  );
  match(
    page,
    /<AgentCollabOrbitSection\s*\/?>[\s\S]*<LiveOpsHorizonSection\s*\/?>[\s\S]*\/\* ── LATEST SIGNAL CARD ── \*\//,
    "Phase 10 should land after the agent collaboration orbit and before current mission/latest signal",
  );

  doesNotMatch(
    sectionSlice + renderSlice,
    /Math\.random\(|Date\.now\(|setInterval\(|fetch\(|twitter|xurl|sendTweet|postTweet|wallet action|payment client|transfer\(|useAccount|writeContract/i,
    "Phase 10 section must stay deterministic and side-effect free",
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
    "live-ops-horizon__lane",
    "live-ops-horizon__pulse",
    "live-ops-horizon__console",
    "live-ops-horizon__metrics",
  ]) {
    match(
      globals,
      new RegExp(`\\.${className}\\b`),
      `globals.css missing .${className}`,
    );
  }

  match(
    globals,
    /@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)[\s\S]*\.live-ops-horizon__lane/,
    "Phase 10 hover polish should be scoped to hover-capable pointers",
  );
  match(
    globals,
    /@media\s*\(max-width:\s*767px\)[\s\S]*\.live-ops-horizon[\s\S]*\.live-ops-horizon__stage[\s\S]*\.live-ops-horizon__rail/,
    "Phase 10 mobile layout should explicitly tune section, stage, and rail",
  );
  match(
    globals,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.live-ops-horizon__pulse[\s\S]*\.live-ops-horizon__lane/,
    "Phase 10 reduced-motion block should stop pulse/lane animations",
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
