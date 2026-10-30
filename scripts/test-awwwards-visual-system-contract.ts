import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { ok, match, doesNotMatch } from "node:assert/strict";

const componentPaths = {
  cinematicSection: "app/components/CinematicSection.tsx",
  commandBentoCard: "app/components/CommandBentoCard.tsx",
};

async function read(path: string) {
  return readFile(path, "utf-8");
}

async function assertComponents() {
  ok(
    existsSync(componentPaths.cinematicSection),
    "CinematicSection component should exist",
  );
  ok(
    existsSync(componentPaths.commandBentoCard),
    "CommandBentoCard component should exist",
  );

  const cinematic = await read(componentPaths.cinematicSection);
  const bento = await read(componentPaths.commandBentoCard);

  match(
    cinematic,
    /export default function CinematicSection|export default CinematicSection/,
    "CinematicSection should default export the primitive",
  );
  match(
    cinematic,
    /data-cinematic-section/,
    "CinematicSection should expose a stable browser QA hook",
  );
  match(
    cinematic,
    /aria-hidden="true"|aria-hidden=\{true\}/,
    "CinematicSection decorative depth layers should be aria-hidden",
  );
  match(
    cinematic,
    /<section/,
    "CinematicSection should render semantic section markup",
  );
  doesNotMatch(
    cinematic,
    /<canvas|three|webgl|react-three|@react-three/i,
    "Phase 1 CinematicSection must stay CSS/React only, no WebGL/canvas",
  );

  match(
    bento,
    /export default function CommandBentoCard|export default CommandBentoCard/,
    "CommandBentoCard should default export the primitive",
  );
  match(
    bento,
    /data-command-bento-card/,
    "CommandBentoCard should expose a stable browser QA hook",
  );
  match(
    bento,
    /href\?/,
    "CommandBentoCard should support optional links for CTA cards",
  );
  match(
    bento,
    /command-bento-card__status/,
    "CommandBentoCard should include a mono status lane",
  );
  doesNotMatch(
    bento,
    /<canvas|three|webgl|react-three|@react-three/i,
    "Phase 1 CommandBentoCard must stay CSS/React only, no WebGL/canvas",
  );
}

async function assertHomepageWiring() {
  const page = await read("app/page.tsx");

  // The concise redesign no longer wires the old cinematic/bento primitives
  // onto the homepage; the primitives remain available but are not homepage
  // blocks anymore.
  doesNotMatch(
    page,
    /CinematicSection/,
    "concise homepage should not render the old CinematicSection block",
  );
  doesNotMatch(
    page,
    /CommandBentoCard/,
    "concise homepage should not render the old CommandBentoCard block",
  );

  match(
    page,
    /<span className="hero-title-line hero-title-line--statement">\s*Code\.\s*<\/span>[\s\S]*<span className="hero-title-line hero-title-line--statement">\s*Culture\.\s*<\/span>[\s\S]*hero-title-base-row[\s\S]*BASE_LOGO_URL[\s\S]*hero-title-base-period/,
    "homepage should preserve the Code. Culture. Base-logo-period statement title",
  );
  match(
    page,
    /\{HOME_TAGLINE\}/,
    "homepage should render the shared one-sentence tagline constant",
  );
  for (const cta of ["Explore the API", "Paraswarm Market", "Social Feed"]) {
    match(page, new RegExp(cta), `homepage should preserve CTA: ${cta}`);
  }
}

async function assertCssAndPackage() {
  const globals = await read("app/globals.css");
  const pkg = await read("package.json");

  for (const className of [
    "cinematic-section",
    "cinematic-section__frame",
    "cinematic-noise",
    "cinematic-depth-orb",
    "command-bento-card",
    "command-bento-card__status",
    "command-bento-card__metric",
  ]) {
    match(
      globals,
      new RegExp(`\\.${className}`),
      `globals.css should define .${className}`,
    );
  }

  match(
    globals,
    /@media\s*\(hover:\s*hover\)[\s\S]*\.command-bento-card/,
    "bento hover effects should be scoped to hover-capable devices",
  );
  match(
    globals,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*(cinematic-section|command-bento-card|cinematic-depth-orb|cinematic-noise)/,
    "cinematic visual system should include reduced-motion overrides",
  );
  doesNotMatch(
    globals,
    /rainbow|linear-gradient\([^)]*red[^)]*orange[^)]*yellow/i,
    "visual system should avoid generic rainbow gradient slop",
  );
  match(
    pkg,
    /"test:awwwards-visual-system"\s*:\s*"npx tsx scripts\/test-awwwards-visual-system-contract\.ts"/,
    "package.json should expose test:awwwards-visual-system",
  );
}

async function main() {
  await assertComponents();
  await assertHomepageWiring();
  await assertCssAndPackage();

  console.log("Awwwards visual system contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
