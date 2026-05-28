import { readFile } from "node:fs/promises";
import { ok, match, doesNotMatch, strictEqual } from "node:assert/strict";

const files = {
  page: "app/page.tsx",
  css: "app/globals.css",
  packageJson: "package.json",
  admin: "app/admin/page.tsx",
  adminSocial: "app/admin/social/page.tsx",
};

async function read(path: string) {
  return readFile(path, "utf8");
}

function assertOriginTransmissionData(page: string) {
  match(
    page,
    /const\s+ORIGIN_TRANSMISSION_FRAMES\s*=\s*\[/,
    "Phase 7 should define deterministic origin transmission frame data",
  );

  for (const token of [
    "Betrayal Signal",
    "Based NUKEM Forge",
    "DEVIO Co-Creator Layer",
    "Base Command Center",
  ]) {
    ok(page.includes(token), `origin transmission should include ${token}`);
  }

  for (const token of [
    "ashes-to-agent",
    "scam-filter-forge",
    "collab-layer-online",
    "base-command-center",
  ]) {
    ok(
      page.includes(token),
      `origin transmission frame ids should include ${token}`,
    );
  }
}

function assertOriginTransmissionSection(page: string) {
  match(
    page,
    /function\s+OriginTransmissionSection\s*\(/,
    "Phase 7 should render a dedicated OriginTransmissionSection",
  );
  match(
    page,
    /eyebrow="phase 7 \/ origin transmission"/,
    "Phase 7 section should be labeled",
  );
  match(
    page,
    /data-phase7-origin-transmission/,
    "Phase 7 section needs a stable browser hook",
  );
  match(
    page,
    /data-origin-transmission-stage/,
    "Origin transmission stage needs a stable browser hook",
  );
  match(
    page,
    /data-origin-transmission-frame/,
    "Origin transmission frames need stable browser hooks",
  );
  match(
    page,
    /data-origin-transmission-beam/,
    "Origin transmission beams need stable browser hooks",
  );
  match(
    page,
    /data-origin-transmission-terminal/,
    "Origin transmission terminal needs a stable browser hook",
  );
  match(
    page,
    /ORIGIN_TRANSMISSION_FRAMES\.map/,
    "Origin transmission frames should render from data",
  );
  match(
    page,
    /<HomepageScrollStory\s*\/>[\s\S]*<OriginTransmissionSection\s*\/>[\s\S]*<DevioNeuralCoreSection\s*\/>/,
    "Origin transmission should bridge the scroll story into the neural core",
  );
}

function assertOriginTransmissionCss(css: string) {
  for (const selector of [
    ".origin-transmission",
    ".origin-transmission__stage",
    ".origin-transmission__beam",
    ".origin-transmission__frame",
    ".origin-transmission__terminal",
    ".origin-transmission__scanline",
  ]) {
    ok(css.includes(selector), `globals.css should style ${selector}`);
  }

  match(
    css,
    /@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)[\s\S]*\.origin-transmission__frame:hover/,
    "Phase 7 hover polish should be gated to fine pointers",
  );
  match(
    css,
    /@media\s*\(max-width:\s*767px\)[\s\S]*\.origin-transmission__stage/,
    "Phase 7 should include mobile stage layout handling",
  );
  match(
    css,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.origin-transmission/,
    "Phase 7 animation/depth layers should be covered by reduced-motion rules",
  );
}

function assertNoAdminLeak(page: string, admin: string, adminSocial: string) {
  for (const adminSource of [admin, adminSocial]) {
    doesNotMatch(
      adminSource,
      /OriginTransmissionSection|data-phase7-origin-transmission|origin-transmission/,
      "Phase 7 cinematic origin transmission must not mount on admin routes",
    );
  }

  const phase7Source = page.slice(
    page.indexOf("const ORIGIN_TRANSMISSION_FRAMES"),
    page.indexOf("const STORY_BEATS"),
  );
  doesNotMatch(
    phase7Source,
    /Math\.random\(|Date\.now\(|canvas|getContext\(|webgl|three/i,
    "Phase 7 should stay deterministic and native CSS/DOM, not random/WebGL",
  );
  doesNotMatch(
    phase7Source,
    /fake|placeholder|lorem ipsum/i,
    "Phase 7 copy should avoid placeholder/fake claims",
  );
}

async function main() {
  const [page, css, pkgRaw, admin, adminSocial] = await Promise.all([
    read(files.page),
    read(files.css),
    read(files.packageJson),
    read(files.admin),
    read(files.adminSocial),
  ]);
  const pkg = JSON.parse(pkgRaw);

  assertOriginTransmissionData(page);
  assertOriginTransmissionSection(page);
  assertOriginTransmissionCss(css);
  assertNoAdminLeak(page, admin, adminSocial);
  strictEqual(
    pkg.scripts?.["test:phase7-origin-transmission"],
    "npx tsx scripts/test-phase7-origin-transmission-contract.ts",
    "package.json should expose npm run test:phase7-origin-transmission",
  );

  console.log("Phase 7 origin transmission contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
