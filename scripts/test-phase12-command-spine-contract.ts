import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { ok, match, doesNotMatch, equal } from "node:assert/strict";

const files = {
  page: "app/page.tsx",
  globals: "app/globals.css",
  pkg: "package.json",
  admin: "app/admin/page.tsx",
  adminSocial: "app/admin/social/page.tsx",
};

function sliceBetween(source: string, start: string, end: string) {
  const startIndex = source.indexOf(start);
  ok(startIndex >= 0, `missing start marker: ${start}`);
  const endIndex = source.indexOf(end, startIndex + start.length);
  ok(endIndex >= 0, `missing end marker: ${end}`);
  return source.slice(startIndex, endIndex);
}

async function assertHomepageCommandSpine() {
  const page = await readFile(files.page, "utf8");
  const globals = await readFile(files.globals, "utf8");
  const pkg = JSON.parse(await readFile(files.pkg, "utf8"));

  const dataSlice = sliceBetween(
    page,
    "const COMMAND_SPINE_STEPS = [",
    "const SYSTEM_TELEMETRY_SIGNALS = [",
  );
  const renderSlice = sliceBetween(
    page,
    "function CommandSpineSection()",
    "function LiveOpsHorizonSection()",
  );
  const homepageSlice = sliceBetween(
    page,
    "<SystemTelemetrySection />",
    "{/* ── LATEST SIGNAL CARD ── */}",
  );

  match(
    dataSlice,
    /id:\s*"listen"[\s\S]*id:\s*"filter"[\s\S]*id:\s*"review"[\s\S]*id:\s*"publish"[\s\S]*id:\s*"monetize"/,
    "Phase 12 command spine must define five ordered deterministic steps",
  );
  equal(
    (dataSlice.match(/id:\s*"/g) ?? []).length,
    5,
    "expected exactly five command spine steps",
  );
  for (const required of [
    "listen",
    "filter",
    "review",
    "publish",
    "monetize",
    "sideEffects=false",
    "x402",
    "review-first",
    "public-safe",
  ]) {
    match(
      dataSlice + renderSlice,
      new RegExp(required.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"),
      `missing required command spine copy: ${required}`,
    );
  }

  match(
    renderSlice,
    /data-phase12-command-spine/,
    "missing phase 12 section hook",
  );
  match(
    renderSlice,
    /data-command-spine-stage/,
    "missing command spine stage hook",
  );
  match(
    renderSlice,
    /data-command-spine-step=\{step\.id\}/,
    "missing command spine step hook",
  );
  match(
    renderSlice,
    /data-command-spine-path/,
    "missing command spine path hook",
  );
  match(
    renderSlice,
    /data-command-spine-terminal/,
    "missing command spine terminal hook",
  );
  match(
    renderSlice,
    /COMMAND_SPINE_STEPS\.map/,
    "steps must render from deterministic data array",
  );
  match(
    renderSlice,
    /data-magnetic-target/,
    "command spine cards should preserve premium interaction hooks",
  );
  match(
    renderSlice,
    /data-premium-intensity="0\.2/,
    "command spine cards should use low-intensity magnetic polish",
  );
  match(
    renderSlice,
    /CinematicSection/,
    "command spine must use the cinematic section primitive",
  );

  match(
    homepageSlice,
    /<CommandSpineSection \/>/,
    "homepage must render CommandSpineSection after SystemTelemetrySection",
  );

  const forbidden = [
    /Math\.random\(/,
    /Date\.now\(/,
    /setInterval\(/,
    /fetch\(/,
    /twitter/i,
    /xurl/i,
    /sendTweet/i,
    /postTweet/i,
    /writeContract/i,
    /useAccount/i,
    /wallet action/i,
    /payment client/i,
    /transfer\(/i,
    /canvas/i,
    /webgl/i,
    /three/i,
  ];
  for (const pattern of forbidden) {
    doesNotMatch(
      dataSlice,
      pattern,
      `data slice should not include ${pattern}`,
    );
    doesNotMatch(
      renderSlice,
      pattern,
      `render slice should not include ${pattern}`,
    );
  }

  for (const selector of [
    ".command-spine",
    ".command-spine__stage",
    ".command-spine__path",
    ".command-spine__step",
    ".command-spine__terminal",
    ".command-spine__rail",
  ]) {
    match(
      globals,
      new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
      `missing CSS selector ${selector}`,
    );
  }
  match(
    globals,
    /@media \(hover: hover\) and \(pointer: fine\)[\s\S]*\.command-spine__step:hover/,
    "hover polish must be fine-pointer gated",
  );
  match(
    globals,
    /@media \(max-width: 767px\)[\s\S]*\.command-spine/,
    "mobile command spine CSS missing",
  );
  match(
    globals,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.command-spine/,
    "reduced-motion command spine CSS missing",
  );

  equal(
    pkg.scripts?.["test:phase12-command-spine"],
    "npx tsx scripts/test-phase12-command-spine-contract.ts",
    "package.json must expose phase 12 contract script",
  );
}

async function assertAdminIsolation() {
  const admin = existsSync(files.admin)
    ? await readFile(files.admin, "utf8")
    : "";
  const adminSocial = existsSync(files.adminSocial)
    ? await readFile(files.adminSocial, "utf8")
    : "";
  for (const source of [admin, adminSocial]) {
    doesNotMatch(
      source,
      /CommandSpineSection|data-phase12-command-spine|command-spine/i,
      "admin routes must not import/render command spine section",
    );
  }
}

async function main() {
  await assertHomepageCommandSpine();
  await assertAdminIsolation();
  console.log("Phase 12 command spine contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
