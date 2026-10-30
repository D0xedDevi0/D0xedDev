import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { ok, match, doesNotMatch } from "node:assert/strict";

// Focused contract test for the 2026-10-30 "truth and navigation" redesign.
// Asserts the homepage is a concise, truthful decide/learn surface and that
// navigation is grouped with admin access demoted (but preserved).
// Run: node scripts/test-homepage-nav-contract.ts

const PAGE = "app/page.tsx";
const NAV = "app/components/NavBar.tsx";
const CONSTANTS = "app/lib/constants.ts";

function escape(src: string) {
  return src.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function read(path: string) {
  ok(existsSync(path), `${path} should exist`);
  return readFile(path, "utf8");
}

// 1. Homepage is a concise decide/learn surface, not a live-figures dashboard.
async function assertHomepageIsTruthfulAndConcise() {
  const page = await read(PAGE);
  const constants = await read(CONSTANTS);

  match(constants, /HOME_TAGLINE\s*=/, "constants should define a single truthful tagline");
  match(page, /HOME_TAGLINE/, "homepage should render the single-sentence tagline");

  // No unverifiable live/revenue/trading/market figures or premium widgets.
  const banned = [
    "$DEVIO PRICE",
    "MARKET CAP",
    "HOLDERS",
    "formatUsd",
    "formatCompact",
    "marketCap",
    "token?.price",
    "/api/token/stats",
    "DevioSwapWidget",
    "DevioFeeDashboard",
    "DevioBankrStats",
    "MeshMemorySection",
    "PremiumInteractionLayer",
    "HomepageScrollStory",
    "BaseAzulUpgradeSection",
    "SignalConstellationSection",
    "DevioNeuralCoreSection",
  ];
  for (const needle of banned) {
    doesNotMatch(
      page,
      new RegExp(escape(needle)),
      `homepage should not surface fabricated live figures or premium widgets: "${needle}"`,
    );
  }

  // No heavy motion/3D dependencies or inline webgl.
  doesNotMatch(
    page,
    /from\s+["'](?:lenis|gsap|three|@react-three\/fiber)/i,
    "homepage should not import heavy motion/3D dependencies",
  );
  doesNotMatch(
    page,
    /<canvas|getContext\(["']webgl/i,
    "homepage should not inline canvas/WebGL",
  );
}

// 2. Base-native brand identity is preserved.
async function assertBrandIdentityPreserved() {
  const page = await read(PAGE);

  match(page, /Code\./, "hero should keep the 'Code.' statement");
  match(page, /Culture\./, "hero should keep the 'Culture.' statement");
  match(page, /BASE_LOGO_URL/, "hero should keep the Base stencil logo");
  match(page, /hero-title-base-period/, "hero should keep the Base-logo period treatment");
  match(page, /<BaseSignalField\s*\/?>/, "hero should render the Base Signal Field");
  match(
    page,
    /<AgentAura[\s\S]*tone=\{auraTone\}/,
    "hero should render AgentAura with the brand tone",
  );
  match(page, /DevioLogoMark/, "homepage should render the shared logo primitive");
  match(
    page,
    /const\s+auraTone:\s*AgentAuraTone\s*=\s*useMemo/,
    "brand tone should be derived with useMemo, not a live-status claim",
  );
}

// 3. A small number of clear, grouped destinations leading to existing routes.
async function assertDestinationsAreClearAndReal() {
  const page = await read(PAGE);
  const constants = await read(CONSTANTS);

  match(constants, /HOME_DESTINATIONS/, "constants should define homepage destinations");
  match(page, /HOME_DESTINATIONS/, "homepage should render destinations from constants");
  match(page, /data-home-destinations/, "destinations need a stable browser QA hook");

  for (const href of ["/social", "/trading", "/intel", "/paraswarm", "/api", "/token"]) {
    match(
      constants,
      new RegExp(`href:\\s*["']${escape(href)}["']`),
      `destinations should include ${href}`,
    );
  }

  // Full catalog preserved for navigation (admin access intact, not lost).
  for (const href of ["/admin", "/admin/social", "/revenue", "/agents", "/learn"]) {
    match(
      constants,
      new RegExp(`href:\\s*["']${escape(href)}["']`),
      `nav catalog should preserve ${href}`,
    );
  }
}

// 4. Accessible: main landmark, heading hierarchy, skip link.
async function assertAccessibility() {
  const page = await read(PAGE);

  match(page, /<main[\s\S]*id="main"/, "homepage should expose an id=main landmark");
  match(page, /href="#main"/, "homepage should provide a skip-to-content link");
  ok(page.indexOf('href="#main"') < page.indexOf('<NavBar />') && page.indexOf('<NavBar />') < page.indexOf('id="main"'), "skip link must precede nav and target must follow nav");
  match(page, /id="main"\s+tabIndex=\{-1\}/, "skip target must be programmatically focusable");
  match(page, /<(?:motion\.)?h1/, "homepage should have an h1 brand statement");
}

// 5. Navigation: grouped, admin demoted but preserved.
async function assertNavigationGroupedAndAdminDemoted() {
  const nav = await read(NAV);
  const constants = await read(CONSTANTS);

  match(nav, /filteredMenuGroups\.map/, "nav should render grouped dropdown links");
  match(nav, /aria-expanded=\{menuOpen\}/, "nav trigger should expose expanded state");
  match(nav, /Command menu/, "nav should expose the command menu");
  match(nav, /NAV_DEMOTED_GROUPS/, "nav should reference demoted groups so admin is de-emphasized");

  // The visible top-level filter must not promote admin.
  const topFilter = nav.match(
    /TOP_LINKS\s*=\s*NAV_LINKS\.filter\(\(link\)\s*=>\s*\[([^\]]*)\]/,
  );
  ok(topFilter, "nav should derive top-level links from NAV_LINKS via a filter");
  doesNotMatch(topFilter![1], /\/admin/, "admin should NOT be a prominent top-level link");
  match(topFilter![1], /\/social/, "top-level nav should keep primary product routes");

  // Admin routes stay reachable, grouped under Ops, labelled Social Ops (no /ops route).
  match(constants, /group:\s*["']Ops["']/, "admin routes should stay grouped under Ops");
  match(constants, /href:\s*["']\/admin["']/, "admin access should remain in the catalog");
  match(constants, /href:\s*["']\/admin\/social["']/, "social ops access should remain in the catalog");
  match(constants, /label:\s*["']Social Ops["']/, "social ops label should be preserved");
  doesNotMatch(constants, /href:\s*["']\/ops["']/, "no standalone /ops route should be advertised");
  match(constants, /proof:\s*["']Receipts over promises["']/, "structural proof cues should be preserved");
  match(constants, /group:\s*["']Core["']/, "nav links should stay grouped (Core)");
  match(constants, /group:\s*["']Builder["']/, "nav links should stay grouped (Builder)");
}

async function main() {
  await assertHomepageIsTruthfulAndConcise();
  await assertBrandIdentityPreserved();
  await assertDestinationsAreClearAndReal();
  await assertAccessibility();
  await assertNavigationGroupedAndAdminDemoted();
  console.log("homepage + navigation contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
