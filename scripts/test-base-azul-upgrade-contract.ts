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

function assertBaseAzulData(page: string) {
  match(
    page,
    /const\s+BASE_AZUL_UPGRADE_FACTS\s*=\s*\[/,
    "Base Azul lane should define deterministic upgrade facts",
  );

  for (const token of [
    "Base Azul",
    "officially live on mainnet",
    "multiproofs",
    "base-reth-node",
    "base-consensus",
    "Osaka",
    "1 Gigagas/s",
    "Flashblocks",
    "May 13, 2026",
  ]) {
    ok(
      page.includes(token),
      `Base Azul copy should include source fact: ${token}`,
    );
  }

  for (const token of ["99%", "5,000 TPS", "1 day", "$250,000"]) {
    ok(page.includes(token), `Base Azul receipts should include ${token}`);
  }

  for (const token of [
    "https://blog.base.dev/introducing-base-azul",
    "https://x.com/base/status/2060066368200876512",
    "https://docs.base.org/base-chain/node-operators/base-v1-upgrade",
    "https://specs.base.org/upgrades/azul/proofs",
  ]) {
    ok(page.includes(token), `Base Azul section should link to ${token}`);
  }
}

function assertBaseAzulSection(page: string) {
  match(
    page,
    /function\s+BaseAzulUpgradeSection\s*\(/,
    "Base Azul lane should render a dedicated BaseAzulUpgradeSection",
  );
  match(
    page,
    /eyebrow="base azul \/ mainnet upgrade"/,
    "Base Azul section should be labeled",
  );
  match(
    page,
    /data-base-azul-upgrade/,
    "Base Azul section needs a stable browser hook",
  );
  match(
    page,
    /data-base-azul-stage/,
    "Base Azul stage needs a stable browser hook",
  );
  match(
    page,
    /data-base-azul-fact/,
    "Base Azul fact cards need stable browser hooks",
  );
  match(
    page,
    /data-base-azul-social-draft/,
    "Base Azul social draft rail needs stable browser hooks",
  );
  match(
    page,
    /BASE_AZUL_UPGRADE_FACTS\.map/,
    "Base Azul facts should render from deterministic data",
  );
  match(
    page,
    /BASE_AZUL_SOCIAL_DRAFTS\.map/,
    "Base Azul safe social drafts should render from deterministic data",
  );
  match(
    page,
    /<LiveCommandStrip[\s\S]*<BaseAzulUpgradeSection\s*\/>[\s\S]*<SignalConstellationSection\s*\/>/,
    "Base Azul should bridge the live command strip into the signal constellation",
  );
}

function assertBaseAzulSocialDrafts(page: string) {
  match(
    page,
    /const\s+BASE_AZUL_SOCIAL_DRAFTS\s*=\s*\[/,
    "Base Azul lane should include safe website-social draft copy",
  );

  for (const token of [
    "safe-only draft",
    "No live post from this page",
    "Base Azul is live",
    "receipts over promises",
  ]) {
    ok(
      page.includes(token),
      `Base Azul social draft rail should include ${token}`,
    );
  }

  const draftSource = page.slice(
    page.indexOf("const BASE_AZUL_SOCIAL_DRAFTS"),
    page.indexOf("const RECEIPTS"),
  );
  doesNotMatch(
    draftSource,
    /postTweet|twitterClient|xurl|SOCIAL_LIVE_POSTING_APPROVED|fetch\(/,
    "Base Azul social lane must be static/draft-only and never trigger posting or network actions",
  );
}

function assertBaseAzulCss(css: string) {
  for (const selector of [
    ".base-azul-upgrade",
    ".base-azul-upgrade__stage",
    ".base-azul-upgrade__orb",
    ".base-azul-upgrade__fact",
    ".base-azul-upgrade__social",
    ".base-azul-upgrade__cta",
  ]) {
    ok(css.includes(selector), `globals.css should style ${selector}`);
  }

  const baseAzulStart = css.indexOf(".base-azul-upgrade {");
  const baseAzulEnd = css.indexOf(".origin-transmission {");
  ok(
    baseAzulStart !== -1 && baseAzulEnd !== -1 && baseAzulEnd > baseAzulStart,
    "globals.css should keep the Base Azul CSS section markers",
  );
  const baseAzulCssSection = css.slice(baseAzulStart, baseAzulEnd);

  match(
    baseAzulCssSection,
    /#0000ff/i,
    "Base Azul visuals should lean into the literal Azul/Base blue token #0000FF",
  );
  match(
    css,
    /@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)[\s\S]*\.base-azul-upgrade__fact:hover/,
    "Base Azul hover polish should be gated to fine pointers",
  );
  match(
    css,
    /@media\s*\(max-width:\s*767px\)[\s\S]*\.base-azul-upgrade__stage/,
    "Base Azul should include mobile stage layout handling",
  );
  match(
    css,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.base-azul-upgrade/,
    "Base Azul motion/depth layers should be covered by reduced-motion rules",
  );
}

function assertNoAdminLeak(page: string, admin: string, adminSocial: string) {
  for (const adminSource of [admin, adminSocial]) {
    doesNotMatch(
      adminSource,
      /BaseAzulUpgradeSection|data-base-azul-upgrade|base-azul-upgrade/,
      "Base Azul cinematic section must not mount on admin routes",
    );
  }

  const phaseSource = page.slice(
    page.indexOf("const BASE_AZUL_UPGRADE_FACTS"),
    page.indexOf("const RECEIPTS"),
  );
  doesNotMatch(
    phaseSource,
    /Math\.random\(|Date\.now\(|canvas|getContext\(|webgl|three/i,
    "Base Azul section should stay deterministic and native CSS/DOM",
  );
  doesNotMatch(
    phaseSource,
    /fake|placeholder|lorem ipsum/i,
    "Base Azul copy should avoid placeholder/fake claims",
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

  assertBaseAzulData(page);
  assertBaseAzulSection(page);
  assertBaseAzulSocialDrafts(page);
  assertBaseAzulCss(css);
  assertNoAdminLeak(page, admin, adminSocial);
  strictEqual(
    pkg.scripts?.["test:base-azul-upgrade"],
    "npx tsx scripts/test-base-azul-upgrade-contract.ts",
    "package.json should expose npm run test:base-azul-upgrade",
  );

  console.log("Base Azul upgrade contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
