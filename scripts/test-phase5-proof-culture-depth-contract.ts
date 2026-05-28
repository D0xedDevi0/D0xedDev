import { readFile } from "node:fs/promises";
import { ok, match, doesNotMatch } from "node:assert/strict";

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

function collectMediaBlocks(css: string, mediaQuery: string) {
  const blocks: string[] = [];
  let searchFrom = 0;

  while (searchFrom < css.length) {
    const start = css.indexOf(mediaQuery, searchFrom);
    if (start < 0) break;

    const blockStart = css.indexOf("{", start);
    if (blockStart < 0) break;

    let depth = 1;
    let cursor = blockStart + 1;
    while (cursor < css.length && depth > 0) {
      const char = css[cursor];
      if (char === "{") depth += 1;
      if (char === "}") depth -= 1;
      cursor += 1;
    }

    if (depth === 0) {
      blocks.push(css.slice(start, cursor));
      searchFrom = cursor;
      continue;
    }

    break;
  }

  return blocks;
}

function assertPhase5Data(page: string) {
  match(
    page,
    /const\s+PROOF_TIMELINE\s*=\s*\[/,
    "Phase 5 should define a proof timeline data model",
  );
  for (const token of [
    "bounded live windows",
    "review gates",
    "x402 receipts",
    "Base builder culture",
  ]) {
    ok(page.includes(token), `proof timeline should include ${token}`);
  }

  match(
    page,
    /const\s+CULTURE_ARTIFACTS\s*=\s*\[/,
    "Phase 5 should define a culture artifact data model",
  );
  for (const token of ["anthem", "media channels", "Based NUKEM", "$DEVIO"]) {
    ok(page.includes(token), `culture artifacts should include ${token}`);
  }

  match(
    page,
    /const\s+UTILITY_UNLOCKS\s*=\s*\[/,
    "Phase 5 should define utility unlock data",
  );
  for (const token of ["Free endpoints", "Premium intel", "Sponsor screening"]) {
    ok(page.includes(token), `utility unlocks should include ${token}`);
  }
}

function assertPhase5Sections(page: string) {
  match(
    page,
    /function\s+ProofCultureDepthSection\s*\(/,
    "Phase 5 should render a dedicated proof/culture section",
  );
  match(
    page,
    /eyebrow="phase 5 \/ proof \+ utility depth"/,
    "Phase 5 section should be explicitly labeled",
  );
  match(
    page,
    /data-phase5-proof-culture/,
    "Phase 5 section needs a stable browser hook",
  );
  match(
    page,
    /data-proof-timeline/,
    "Phase 5 proof timeline needs a stable hook",
  );
  match(
    page,
    /data-culture-artifacts/,
    "Phase 5 culture artifacts need a stable hook",
  );
  match(
    page,
    /data-utility-unlocks/,
    "Phase 5 utility unlocks need a stable hook",
  );
  match(
    page,
    /PROOF_TIMELINE\.map/,
    "Phase 5 should render proof timeline from data",
  );
  match(
    page,
    /CULTURE_ARTIFACTS\.map/,
    "Phase 5 should render culture artifacts from data",
  );
  match(
    page,
    /UTILITY_UNLOCKS\.map/,
    "Phase 5 should render utility unlocks from data",
  );
  match(
    page,
    /<ProofCultureDepthSection\s*\/?>/,
    "Homepage should mount the Phase 5 section",
  );
  match(
    page,
    /<ReceiptsSection\s*\/?>[\s\S]*<ProofCultureDepthSection\s*\/?>/,
    "Phase 5 proof/culture depth should follow the existing receipts grid",
  );
}

function assertCss(css: string) {
  for (const selector of [
    ".phase5-proof-culture",
    ".proof-timeline",
    ".proof-timeline__item",
    ".culture-artifacts",
    ".utility-unlock-grid",
    ".phase5-proof-culture__backdrop",
  ]) {
    ok(css.includes(selector), `globals.css should style ${selector}`);
  }
  match(
    css,
    /@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)[\s\S]*\.proof-timeline__item:hover/,
    "Phase 5 hover polish should be gated to fine pointers",
  );
  const reducedMotionBlocks = collectMediaBlocks(css, "@media (prefers-reduced-motion: reduce)");
  ok(
    reducedMotionBlocks.some((block) => block.includes(".phase5-proof-culture")),
    "Phase 5 animated/depth layers should be covered by reduced-motion rules",
  );
  match(
    css,
    /@media\s*\(max-width:\s*767px\)[\s\S]*\.proof-timeline/,
    "Phase 5 should include mobile timeline layout handling",
  );
}

function assertNoAdminLeak(page: string, admin: string, adminSocial: string) {
  for (const adminSource of [admin, adminSocial]) {
    doesNotMatch(
      adminSource,
      /ProofCultureDepthSection|data-phase5-proof-culture|phase5-proof-culture/,
      "Phase 5 cinematic proof/culture section must not mount on admin routes",
    );
  }
  const phase5Start = page.indexOf("const PROOF_TIMELINE");
  const phase5End = page.indexOf("const STORY_BEATS");
  ok(phase5Start >= 0, "Phase 5 tests expect const PROOF_TIMELINE marker in app/page.tsx");
  ok(phase5End >= 0, "Phase 5 tests expect const STORY_BEATS marker in app/page.tsx");
  ok(phase5End > phase5Start, "Phase 5 tests expect STORY_BEATS marker after PROOF_TIMELINE");
  const phase5Source = page.slice(phase5Start, phase5End);
  doesNotMatch(
    phase5Source,
    /fake|placeholder|lorem ipsum/i,
    "Phase 5 copy should avoid placeholder/fake claims",
  );
  doesNotMatch(
    phase5Source,
    /Math\.random\(|Date\.now\(\)/,
    "Phase 5 should not invent live-looking random proof metrics",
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

  assertPhase5Data(page);
  assertPhase5Sections(page);
  assertCss(css);
  assertNoAdminLeak(page, admin, adminSocial);
  ok(
    pkg.scripts?.["test:phase5-proof-culture-depth"] ===
      "npx tsx scripts/test-phase5-proof-culture-depth-contract.ts",
    "package.json should expose npm run test:phase5-proof-culture-depth",
  );

  console.log("Phase 5 proof/culture depth contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
