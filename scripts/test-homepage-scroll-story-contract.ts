import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { ok, match, doesNotMatch } from "node:assert/strict";

const files = {
  page: "app/page.tsx",
  globals: "app/globals.css",
  constants: "app/lib/constants.ts",
  packageJson: "package.json",
};

function assertExists(path: string) {
  ok(existsSync(path), `${path} should exist`);
}

async function read(path: string) {
  assertExists(path);
  return readFile(path, "utf8");
}

async function assertHomepageBrandStatement() {
  const page = await read(files.page);

  match(
    page,
    /<span className="hero-title-line hero-title-line--statement">\s*Code\.\s*<\/span>[\s\S]*<span className="hero-title-line hero-title-line--statement">\s*Culture\.\s*<\/span>[\s\S]*hero-title-base-row[\s\S]*BASE_LOGO_URL[\s\S]*hero-title-base-period/,
    "hero headline should preserve the Code. Culture. Base-logo-period statement title",
  );
  match(
    page,
    /const\s+BASE_LOGO_URL\s*=\s*"https:\/\/ik\.imagekit\.io\/cgu27mrqq\/Base_logo\.png\?updatedAt=1770836832348"/,
    "homepage should use the supplied official Base stencil logo URL",
  );
  doesNotMatch(
    page,
    /The Based AI Agent Command Center on Base/,
    "old command-center headline should be replaced",
  );
}

async function assertConciseDecideLearnSurface() {
  const page = await read(files.page);
  const constants = await read(files.constants);

  // One-sentence, claim-free tagline lives in constants and is rendered verbatim.
  match(
    constants,
    /export const HOME_TAGLINE\s*=\s*[\s\S]*D0xedDev is a Base-native builder and agent platform[\s\S]*receipts over promises/,
    "HOME_TAGLINE should be the single factual one-sentence site description",
  );
  match(
    page,
    /import\s*\{[^}]*HOME_TAGLINE[^}]*\}\s*from\s*"@\/app\/lib\/constants"/,
    "homepage should import the HOME_TAGLINE constant",
  );
  match(
    page,
    /\{HOME_TAGLINE\}/,
    "homepage hero should render the shared tagline rather than hardcoding claims",
  );

  // Small, grouped set of primary routes.
  match(
    constants,
    /export const HOME_DESTINATIONS[\s\S]*\/social[\s\S]*\/trading[\s\S]*\/intel[\s\S]*\/paraswarm[\s\S]*\/api[\s\S]*\/token/,
    "HOME_DESTINATIONS should expose a small, grouped set of primary routes",
  );
  match(
    page,
    /import\s*\{[^}]*HOME_DESTINATIONS[^}]*\}\s*from\s*"@\/app\/lib\/constants"/,
    "homepage should import HOME_DESTINATIONS",
  );
  match(
    page,
    /function\s+DestinationGrid\s*\(/,
    "homepage should define a DestinationGrid for the primary routes",
  );
  match(
    page,
    /data-home-destinations/,
    "destination grid needs a stable browser QA hook",
  );

  // Base-native visual identity layers in the hero.
  match(
    page,
    /<BaseSignalField\s*\/>/,
    "hero should render the Base signal field",
  );
  match(page, /<AgentAura\s+/, "hero should render the agent identity aura");
  match(page, /<DevioPanel\s+/, "hero should frame the agent identity in a Devio panel");

  // The hero is a single-viewport decide/learn surface.
  match(
    page,
    /aria-labelledby="hero-statement"/,
    "hero section should be a labeled landmark",
  );
  match(
    page,
    /className="relative flex min-h-screen items-center/,
    "hero should be a single-viewport decide/learn surface",
  );
  match(
    page,
    /aria-labelledby="destinations-title"/,
    "destinations section should be a labeled landmark",
  );
  match(page, /<DevioSectionHeader\s+id="destinations-title"/, "destination heading must provide the landmark label target");
  const primitives = await read("app/components/DevioPrimitives.tsx");
  match(primitives, /<h2\s+id=\{id\}/, "section header must apply its id to the actual heading");
}

async function assertScrollStoryRemoved() {
  const page = await read(files.page);
  // The concise redesign intentionally removed the long cinematic scroll story.
  doesNotMatch(page, /STORY_BEATS/, "concise homepage should not define STORY_BEATS");
  doesNotMatch(page, /HomepageScrollStory/, "scroll story component should be removed");
  doesNotMatch(page, /data-homepage-scroll-story/, "scroll story QA hook should be removed");
  doesNotMatch(
    page,
    /data-scroll-rhythm="cinematic-journey"/,
    "cinematic journey rhythm hook should be removed",
  );
  doesNotMatch(page, /data-story-beat/, "story beat QA hooks should be removed");
  doesNotMatch(page, /data-receipt-rail/, "receipt rail QA hook should be removed");
  doesNotMatch(page, /data-builder-culture/, "builder/culture QA hook should be removed");
  doesNotMatch(page, /data-devio-utility/, "devio utility QA hook should be removed");
}

async function assertRestrainedMotion() {
  const page = await read(files.page);

  match(
    page,
    /<MotionConfig\s+reducedMotion="user"\s*>/,
    "homepage should respect the user's reduced-motion preference",
  );
  doesNotMatch(
    page,
    /from\s+["'](?:lenis|gsap|three|@react-three\/fiber)/i,
    "homepage should stay native React/CSS/Framer; no Lenis/GSAP/Three dependencies",
  );
  doesNotMatch(
    page,
    /<canvas|getContext\(["']webgl/i,
    "canvas/WebGL should not leak into the concise homepage",
  );
}

async function assertAccessibility() {
  const page = await read(files.page);

  match(page, /href="#main"/, "homepage should provide a skip-to-content link");
  match(page, /<main\s+id="main"/, "skip link should target a labeled main landmark");
  match(
    page,
    /<motion\.h1[\s\S]*?id="hero-statement"/,
    "the hero statement should be a real h1 heading",
  );
  match(
    page,
    /<div\s+className="absolute inset-0"\s+aria-hidden="true"[\s\S]*?<BaseSignalField\s*\/>/,
    "decorative hero layers should be aria-hidden",
  );
}

async function assertCss() {
  const globals = await read(files.globals);

  for (const className of [
    "hero-title-with-base",
    "hero-title-line",
    "hero-title-base-row",
    "hero-title-base-period",
    "hero-title-base-logo",
    "base-signal-field",
    "agent-aura",
    "digital-noise",
  ]) {
    match(
      globals,
      new RegExp(`\\.${className}\\b`),
      `globals.css missing .${className}`,
    );
  }

  match(
    globals,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.agent-aura[\s\S]*\.base-signal-field/,
    "reduced-motion block should quiet the new Base identity layers",
  );
}

async function assertPackageScript() {
  const packageJson = await read(files.packageJson);
  const pkg = JSON.parse(packageJson) as { scripts?: Record<string, string> };
  ok(
    pkg.scripts?.["test:homepage-scroll-story"] ===
      "npx tsx scripts/test-homepage-scroll-story-contract.ts",
    "package.json should expose npm run test:homepage-scroll-story",
  );
}

async function main() {
  await assertHomepageBrandStatement();
  await assertConciseDecideLearnSurface();
  await assertScrollStoryRemoved();
  await assertRestrainedMotion();
  await assertAccessibility();
  await assertCss();
  await assertPackageScript();
  console.log("homepage scroll story contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
