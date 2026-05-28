import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { ok, match, doesNotMatch } from "node:assert/strict";

const files = {
  page: "app/page.tsx",
  globals: "app/globals.css",
  packageJson: "package.json",
};

function assertExists(path: string) {
  ok(existsSync(path), `${path} should exist`);
}

async function read(path: string) {
  assertExists(path);
  return readFile(path, "utf8");
}

async function assertHomepageStory() {
  const page = await read(files.page);

  match(
    page,
    /const\s+STORY_BEATS\s*=\s*\[/,
    "homepage should define canonical Phase 2 STORY_BEATS",
  );

  for (const beat of [
    "Betrayal becomes the signal",
    "Based NUKEM is forged",
    "AI vigilante scans the neon Base network",
    "D0xed Dev becomes the collaboration layer",
    "Agents coordinate with receipts first",
    "Scam filters defend before hype",
    "x402 unlocks builder-safe intel",
    "The culture compounds on Base",
  ]) {
    match(
      page,
      new RegExp(beat.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
      `missing story beat: ${beat}`,
    );
  }

  match(
    page,
    /<span className="hero-title-line">\s*Agent Social Collaboration\s*<\/span>[\s\S]*<span className="hero-title-base-row">[\s\S]*<span>On<\/span>[\s\S]*<Image[\s\S]*src=\{BASE_LOGO_URL\}[\s\S]*alt="Base"/,
    "hero headline should stack Agent Social Collaboration over On + official Base stencil logo",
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

  match(
    page,
    /function\s+HomepageScrollStory\s*\(/,
    "homepage should expose a HomepageScrollStory component",
  );
  match(
    page,
    /data-homepage-scroll-story/,
    "scroll story needs a stable browser QA hook",
  );
  match(
    page,
    /data-story-beat/,
    "each story beat needs a stable browser QA hook",
  );
  match(
    page,
    /data-receipt-rail/,
    "receipt rail needs a stable browser QA hook",
  );
  match(
    page,
    /data-builder-culture/,
    "builder/culture beat needs a stable browser QA hook",
  );
  match(
    page,
    /data-devio-utility/,
    "$DEVIO utility beat needs a stable browser QA hook",
  );

  match(
    page,
    /<HomepageScrollStory\s*\/?>/,
    "homepage should render the scroll story after the hero/live strip",
  );

  match(
    page,
    /stagger\(Math\.min\(index,\s*2\)\s*\*\s*0\.08\)/,
    "story reveal delays should stay tight so the scroll story never creates dead blank zones",
  );

  doesNotMatch(
    page,
    /from\s+["'](?:lenis|gsap|three|@react-three\/fiber)/i,
    "Phase 2/3 should stay native React/CSS/Framer; no Lenis/GSAP/Three dependencies",
  );
  doesNotMatch(
    page,
    /<canvas|getContext\(["']webgl/i,
    "canvas/WebGL implementation should stay isolated inside the Phase 3 DevioNeuralCore component, not inline in the scroll story",
  );
}

async function assertCss() {
  const globals = await read(files.globals);

  for (const className of [
    "homepage-scroll-story",
    "story-beat",
    "story-beat__index",
    "story-beat__connector",
    "story-beat__visual",
    "story-signal-orbit",
    "receipt-rail",
    "builder-culture",
    "devio-utility",
  ]) {
    match(
      globals,
      new RegExp(`\\.${className}\\b`),
      `globals.css missing .${className}`,
    );
  }

  match(
    globals,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.story-beat[\s\S]*\.story-signal-orbit/,
    "reduced-motion block should cover scroll-story animations",
  );

  match(
    globals,
    /@media\s*\(max-width:\s*767px\)[\s\S]*\.homepage-scroll-story[\s\S]*\.story-beat/,
    "mobile rhythm should explicitly tune the scroll story",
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
  await assertHomepageStory();
  await assertCss();
  await assertPackageScript();
  console.log("homepage scroll story contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
