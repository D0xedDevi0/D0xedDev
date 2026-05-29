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
    /data-scroll-rhythm="cinematic-journey"/,
    "scroll story should expose a cinematic journey rhythm hook for browser QA",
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
    "story-rhythm-marker",
    "story-beat__thread",
    "story-beat__phase",
    "story-journey-bridge",
  ]) {
    match(
      globals,
      new RegExp(`\\.${className}\\b`),
      `globals.css missing .${className}`,
    );
  }

  match(
    globals,
    /\.story-beat:nth-child\(even\)[\s\S]*grid-template-columns:[\s\S]*minmax\(180px,\s*0\.42fr\)[\s\S]*minmax\(0,\s*1fr\)[\s\S]*3\.5rem,[\s\S]*0\.22fr/,
    "desktop story rhythm should alternate beats so the page reads as a cinematic journey, not a repeated card stack",
  );
  match(
    globals,
    /\.story-beat\s*\{[\s\S]*min-height:\s*clamp\(280px,\s*34vw,\s*440px\)/,
    "story beats should be cinematic without oversized blank vertical zones",
  );
  match(
    globals,
    /\.story-beat__visual\s*\{[\s\S]*min-height:\s*clamp\(128px,\s*18vw,\s*190px\)/,
    "story visuals should stay compact enough to avoid empty mobile/desktop dead zones",
  );
  match(
    globals,
    /\.story-journey-bridge\s*\{[\s\S]*margin-top:\s*clamp\(1rem,\s*3vw,\s*2rem\)/,
    "receipt bridge should tighten the handoff into the next cinematic section",
  );
  match(
    globals,
    /\.story-beat__content\s*>\s*p:not\(\.story-beat__kicker\):not\(\.story-beat__phase\)/,
    "story body copy selector must exclude both signal and phase labels for readability",
  );
  match(
    globals,
    /\.story-journey-bridge[\s\S]*grid-template-columns:[\s\S]*minmax\(0,\s*0\.78fr\)[\s\S]*minmax\(0,\s*1fr\)/,
    "receipt/culture bridge should have its own cinematic split layout",
  );

  match(
    globals,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.story-beat[\s\S]*\.story-rhythm-marker[\s\S]*\.story-beat__thread[\s\S]*\.story-signal-orbit/,
    "reduced-motion block should cover scroll-story animations and new rhythm markers",
  );

  match(
    globals,
    /@media\s*\(max-width:\s*767px\)[\s\S]*\.homepage-scroll-story[\s\S]*\.story-beat[\s\S]*\.story-journey-bridge/,
    "mobile rhythm should explicitly tune the scroll story and journey bridge",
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
