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

function assertSignalConstellationData(page: string) {
  match(
    page,
    /const\s+SIGNAL_CONSTELLATION_NODES\s*=\s*\[/,
    "Phase 6 should define signal constellation node data",
  );
  match(
    page,
    /const\s+SIGNAL_CONSTELLATION_ROUTES\s*=\s*\[/,
    "Phase 6 should define signal constellation route data",
  );

  for (const token of [
    "Social Signal",
    "Scam Filter",
    "x402 Intel",
    "Base Culture",
    "Human Review",
    "Receipt Archive",
  ]) {
    ok(page.includes(token), `signal constellation should include ${token}`);
  }

  for (const token of [
    "signal-to-risk",
    "risk-to-review",
    "review-to-x402",
    "x402-to-receipts",
    "culture-to-signal",
  ]) {
    ok(page.includes(token), `signal constellation routes should include ${token}`);
  }
}

function assertSignalConstellationSection(page: string) {
  match(
    page,
    /function\s+SignalConstellationSection\s*\(/,
    "Phase 6 should render a dedicated SignalConstellationSection",
  );
  match(
    page,
    /eyebrow="phase 6 \/ signal constellation"/,
    "Phase 6 section should be labeled",
  );
  match(
    page,
    /data-phase6-signal-constellation/,
    "Phase 6 section needs a stable browser hook",
  );
  match(
    page,
    /data-signal-constellation-map/,
    "Signal constellation map needs a stable browser hook",
  );
  match(
    page,
    /data-signal-node/,
    "Signal nodes need stable browser hooks",
  );
  match(
    page,
    /data-signal-route/,
    "Signal routes need stable browser hooks",
  );
  match(
    page,
    /SIGNAL_CONSTELLATION_NODES\.map/,
    "Signal nodes should render from data",
  );
  match(
    page,
    /SIGNAL_CONSTELLATION_ROUTES\.map/,
    "Signal routes should render from data",
  );
  match(
    page,
    /<LiveCommandStrip[\s\S]*<SignalConstellationSection\s*\/?>[\s\S]*<HomepageScrollStory\s*\/?>/,
    "Signal constellation should bridge the live command strip into the homepage scroll story",
  );
}

function assertSignalConstellationCss(css: string) {
  for (const selector of [
    ".signal-constellation",
    ".signal-constellation__map",
    ".signal-constellation__route",
    ".signal-constellation__node",
    ".signal-constellation__core",
    ".signal-constellation__legend",
  ]) {
    ok(css.includes(selector), `globals.css should style ${selector}`);
  }

  match(
    css,
    /@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)[\s\S]*\.signal-constellation__node:hover/,
    "Phase 6 hover polish should be gated to fine pointers",
  );
  match(
    css,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.signal-constellation/,
    "Phase 6 animation/depth layers should be covered by reduced-motion rules",
  );
  match(
    css,
    /@media\s*\(max-width:\s*767px\)[\s\S]*\.signal-constellation__map/,
    "Phase 6 should include mobile map layout handling",
  );
}

function assertNoAdminLeak(page: string, admin: string, adminSocial: string) {
  for (const adminSource of [admin, adminSocial]) {
    doesNotMatch(
      adminSource,
      /SignalConstellationSection|data-phase6-signal-constellation|signal-constellation/,
      "Phase 6 cinematic signal constellation must not mount on admin routes",
    );
  }

  const phase6Source = page.slice(
    page.indexOf("const SIGNAL_CONSTELLATION_NODES"),
    page.indexOf("const RECEIPTS"),
  );
  doesNotMatch(
    phase6Source,
    /Math\.random\(|Date\.now\(|canvas|getContext\(|webgl|three/i,
    "Phase 6 should stay deterministic and native CSS/SVG, not random/WebGL",
  );
  doesNotMatch(
    phase6Source,
    /fake|placeholder|lorem ipsum/i,
    "Phase 6 copy should avoid placeholder/fake claims",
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

  assertSignalConstellationData(page);
  assertSignalConstellationSection(page);
  assertSignalConstellationCss(css);
  assertNoAdminLeak(page, admin, adminSocial);
  strictEqual(
    pkg.scripts?.["test:phase6-signal-constellation"],
    "npx tsx scripts/test-phase6-signal-constellation-contract.ts",
    "package.json should expose npm run test:phase6-signal-constellation",
  );

  console.log("Phase 6 signal constellation contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
