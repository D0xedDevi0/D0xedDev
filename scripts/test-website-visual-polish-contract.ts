import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";

async function assertCommandMenuIsViewportUsableAndSmooth() {
  const nav = await readFile("app/components/NavBar.tsx", "utf-8");

  assert.match(
    nav,
    /fixed left-3 right-3 top-\[82px\]/,
    "command menu must be viewport-anchored near the top on mobile so it stays visible",
  );
  assert.match(
    nav,
    /max-h-\[min\(72vh,calc\(100dvh-96px\)\)\]/,
    "mobile command menu must use a compact dynamic-viewport height instead of stretching across the screen",
  );
  assert.match(
    nav,
    /overscroll-contain/,
    "mobile command menu should scroll internally without rubber-banding the page underneath",
  );
  assert.match(
    nav,
    /grid grid-cols-2 gap-2 md:grid-cols-4/,
    "mobile command menu should use compact two-column route groups instead of one tall unreadable column",
  );
  assert.match(
    nav,
    /mt-0\.5 hidden text-\[11px\][^"`]*sm:block/,
    "mobile command menu should hide verbose route blurbs until larger screens",
  );
  assert.match(
    nav,
    /mt-1 hidden rounded-full[^"`]*sm:inline-flex/,
    "mobile command menu should hide proof pills until larger screens",
  );
  assert.match(
    nav,
    /sm:max-h-\[min\(720px,calc\(100vh-116px\)\)\]/,
    "command menu should clamp desktop height to the viewport instead of overflowing below the fold",
  );
  assert.match(
    nav,
    /lg:right-\[max\(1rem,calc\(\(100vw-80rem\)\/2\+1rem\)\)\]/,
    "desktop command menu should be pinned inside the max-width shell, not off-screen",
  );
  assert.match(
    nav,
    /transform-gpu animate-\[commandMenuIn_180ms/,
    "command menu should use a short GPU-friendly open animation for smooth premium feel",
  );
  assert.match(
    nav,
    /supports-\[backdrop-filter:blur\(0\)\]:bg-\[rgba\(5,9,20,0\.88\)\]/,
    "command menu should use modern translucent glass when backdrop-filter is supported",
  );
  assert.match(
    nav,
    /const commandMenu = menuOpen/,
    "command menu should be rendered outside the backdrop-filtered nav so fixed positioning uses the viewport",
  );
  assert.match(
    nav,
    /menuPanelRef/,
    "command menu should use a separate panel ref when rendered outside the trigger wrapper",
  );
  assert.match(
    nav,
    /<\/nav>\s*\{commandMenu\}/,
    "command menu panel should be a sibling after nav, not nested inside the blurred nav containing block",
  );
  assert.match(
    nav,
    /rounded-\[2rem\]/,
    "command menu should have a modern soft command-palette radius",
  );
}

async function assertElectricBlueShiftedToCyan() {
  const tailwind = await readFile("tailwind.config.ts", "utf-8");
  const globals = await readFile("app/globals.css", "utf-8");
  const globalsOutsideBrandLoader = globals.replace(
    /\/\* ── DEVIO (?:Pixel Spiral|Black Void Pixel Terminal) Preloader[\s\S]*?\/\* ── Glow utilities/,
    "/* ── Glow utilities",
  );

  assert.doesNotMatch(
    tailwind,
    /#0000ff/i,
    "tailwind theme must not keep pure #0000ff electric-blue tokens",
  );
  assert.match(
    tailwind,
    /"blue-electric":\s*"#00D4FF"/,
    "electric blue token should now resolve to readable cyan",
  );
  assert.match(
    tailwind,
    /electric:\s*"#00D4FF"/,
    "devio electric token should now resolve to readable cyan",
  );
  const baseAzulStart = globalsOutsideBrandLoader.indexOf(
    ".base-azul-upgrade {",
  );
  const baseAzulEnd = globalsOutsideBrandLoader.indexOf(
    ".origin-transmission {",
  );
  assert.ok(
    baseAzulStart !== -1 && baseAzulEnd !== -1 && baseAzulEnd > baseAzulStart,
    "Base Azul CSS section markers should exist for pure-blue exclusion checks",
  );
  const globalsOutsideIntentionalBaseBrand =
    globalsOutsideBrandLoader.slice(0, baseAzulStart) +
    globalsOutsideBrandLoader.slice(baseAzulEnd);
  assert.doesNotMatch(
    globalsOutsideIntentionalBaseBrand,
    /#0000ff|rgba\(0,\s*0,\s*255/i,
    "global CSS outside intentional Base-brand launch visuals should not render pure #0000ff text/grid glow; use cyan/Base-blue blends instead",
  );
  assert.match(
    globals,
    /--electric-blue:\s*#00d4ff;/,
    "CSS electric-blue variable should be cyan",
  );
  assert.match(
    globals,
    /\.gradient-text-ue5\s*{[\s\S]*#67e8f9[\s\S]*#00d4ff/,
    "UE5 gradient text should lead with cyan tones, not pure blue",
  );
}

async function assertHomepageLowerHalfUsesReadableCyanAndCautionYellow() {
  const page = await readFile("app/page.tsx", "utf-8");
  const primitives = await readFile(
    "app/components/DevioPrimitives.tsx",
    "utf-8",
  );

  const lowerHalfStart = page.indexOf("{/* ── BENTO GRID FEATURES");
  assert.ok(
    lowerHalfStart !== -1,
    "homepage lower-half marker should exist for color regression coverage",
  );
  const lowerHalf = page.slice(lowerHalfStart);
  assert.doesNotMatch(
    lowerHalf,
    /text-base-blue(?!-light)/,
    "homepage lower-half visible text accents should not use dark Base blue; use readable cyan/light blue instead",
  );
  assert.doesNotMatch(
    lowerHalf,
    /text-purple|border-purple|bg-purple|from-purple|to-purple/i,
    "homepage lower-half should not reintroduce purple accents",
  );
  assert.match(
    lowerHalf,
    /<span className="text-cyan-blue">BASE<\/span>/,
    "BUILT FOR BASE should use readable cyan-blue instead of dark blue",
  );
  assert.match(
    lowerHalf,
    /<span className="text-amber-300">BASED SPONSORSHIPS<\/span>/,
    "sponsorship caution lane should use caution yellow text instead of blue/purple",
  );
  assert.match(
    primitives,
    /hot:\s*"[^"]*amber/i,
    "hot panel tone should use amber/caution-yellow accents for screened sponsorships",
  );
  assert.doesNotMatch(
    primitives,
    /hot:\s*"[^"]*rgba\(0,82,255/i,
    "hot panel tone should not keep dark Base-blue glows after the caution-yellow change",
  );
}

async function assertD0xPixelSpiralLoader() {
  const preloader = await readFile("app/components/Preloader.tsx", "utf-8");
  const globals = await readFile("app/globals.css", "utf-8");

  assert.doesNotMatch(
    preloader,
    /D0xed_Dev_loading_screen\.mp4|<video|videoRef|LOADING_VIDEO/,
    "preloader should not depend on the old MP4 bumper; it should be a native D0x motion system",
  );
  assert.match(
    preloader,
    /BASE_BLUE\s*=\s*"#0000ff"/,
    "preloader should intentionally use RGB-native Base blue from base.org/brand",
  );
  assert.match(
    preloader,
    /SPIRAL_PIXELS\s*=\s*Array\.from\(\{ length: 88 \}/,
    "preloader should generate a denser radiating spiral of larger pixel squares",
  );
  assert.match(
    preloader,
    /index % 13 === 0 \? 22 : index % 8 === 0 \? 17 : index % 5 === 0 \? 13 : 9/,
    "preloader pixels should radiate bigger around the centered logo",
  );
  assert.match(
    preloader,
    /PRELOADER_DURATION_MS\s*=\s*4_200/,
    "preloader should run long enough to feel like a cinematic boot sequence",
  );
  assert.match(
    preloader,
    /void link|coder core|base handshake/i,
    "preloader should use mysterious vintage-computer boot language, not moodboard copy",
  );
  assert.doesNotMatch(
    preloader,
    /BASED PIXEL|EXPANSION/,
    "preloader should not display the media-vibe prompt as on-screen copy",
  );
  assert.match(
    preloader,
    /D0xed Dev/,
    "preloader should load into the actual D0xed Dev wordmark",
  );
  assert.match(
    preloader,
    /import Image from "next\/image";[\s\S]*import \{ LOGO_URL \} from "@\/app\/lib\/constants";/,
    "preloader should keep the main DEVIO logo asset centered as the brand anchor",
  );
  assert.match(
    preloader,
    /devio-preloader__logo-core[\s\S]*<Image[\s\S]*src=\{LOGO_URL\}/,
    "preloader should render the main logo in the centered loader core",
  );
  assert.match(
    preloader,
    /devio-preloader__logo-halo/,
    "preloader should build the brainstormed Base/coder effects around the centered logo instead of replacing it",
  );
  assert.match(
    preloader,
    /devio-preloader__pixel-word/,
    "preloader should render a dedicated 8-bit pixelated D0xed Dev text treatment",
  );
  assert.match(
    preloader,
    /devio-preloader__pixel/,
    "preloader should render individual pixel-square nodes for the coded spiral",
  );
  assert.match(
    preloader,
    /devio-preloader__circuit/,
    "preloader should add mysterious spiral circuitry rather than simple orbit rings only",
  );
  assert.match(
    preloader,
    /devio-preloader__skip/,
    "preloader should keep an explicit skip control",
  );
  assert.match(
    preloader,
    /PRELOADER_FORCE_QUERY\s*=\s*"devio-loader-preview"/,
    "preloader should expose a safe query-flag preview hook for visual QA without clearing storage",
  );
  assert.match(
    preloader,
    /params\.has\(PRELOADER_FORCE_QUERY\)/,
    "preloader preview query flag should force the loader for visual QA",
  );
  assert.match(
    preloader,
    /PRELOADER_PREVIEW_DURATION_MS\s*=\s*Number\.POSITIVE_INFINITY/,
    "preloader preview mode should stay visible until skipped so visual QA screenshots are reliable",
  );
  assert.match(
    preloader,
    /const completeTimer = isPreview\s*\?\s*undefined\s*:\s*window\.setTimeout\(handleComplete, PRELOADER_DURATION_MS\)/,
    "preloader should only auto-complete outside visual-preview mode",
  );
  assert.match(
    preloader,
    /data-preview=\{isPreview \? "true" : "false"\}/,
    "preloader should mark preview mode for browser visual QA diagnostics",
  );
  assert.match(
    globals,
    /min-height:\s*100dvh/,
    "loader should explicitly fill dynamic viewport height during visual QA",
  );
  assert.match(
    globals,
    /\.devio-preloader\s*{[\s\S]*#0000ff/,
    "global CSS should define the loader with explicit Base blue token usage",
  );
  assert.match(
    globals,
    /image-rendering:\s*pixelated/,
    "loader visuals should preserve a true pixelated coder aesthetic",
  );
  assert.match(
    globals,
    /\.devio-preloader__logo-core\s*{[^}]*place-items:\s*center[^}]*animation:\s*d0xLogoCoreBoot/,
    "main logo core should stay centered while booting with the loader",
  );
  assert.match(
    globals,
    /\.devio-preloader__logo-halo\s*{[^}]*border-radius:\s*9999px[^}]*animation:\s*d0xLogoHaloSpin/,
    "logo halo should carry the Base-inspired spiral energy around the centered logo",
  );
  assert.match(
    globals,
    /\.devio-preloader__logo-core img\s*{[^}]*object-fit:\s*contain/,
    "main logo should be contained and not obscured by effects",
  );
  assert.match(
    globals,
    /\.devio-preloader__pixel-word\s*{[^}]*font-family:\s*var\(--font-mono\)/,
    "pixel wordmark should use a sharp monospace/vintage terminal treatment",
  );
  assert.match(
    globals,
    /\.devio-preloader__pixel-word\s*{[^}]*text-transform:\s*none/,
    "D0xed Dev wordmark should preserve mixed-case brand text",
  );
  assert.match(
    globals,
    /@keyframes d0xVoidBoot/,
    "loader should boot smoothly from a black-screen void before revealing circuitry",
  );
  assert.match(
    globals,
    /@keyframes d0xCircuitTrace/,
    "loader should animate pixel circuitry with a smooth vintage-computer trace",
  );
  assert.match(
    globals,
    /@keyframes d0xPixelSpiral/,
    "loader should define a dedicated spiral expansion keyframe",
  );
  assert.match(
    globals,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*devio-preloader/,
    "loader motion should quiet itself for reduced-motion users",
  );
}

async function assertTopTierDigitalVisualHooks() {
  const page = await readFile("app/page.tsx", "utf-8");
  const globals = await readFile("app/globals.css", "utf-8");

  assert.match(
    page,
    /<span className="hero-title-line hero-title-line--statement">\s*Code\.\s*<\/span>[\s\S]*<span className="hero-title-line hero-title-line--statement">\s*Culture\.\s*<\/span>[\s\S]*hero-title-base-row[\s\S]*BASE_LOGO_URL[\s\S]*<span className="hero-title-base-period" aria-hidden="true">\s*\.\s*<\/span>/,
    "homepage hero should make Code. Culture. Base logo + white period the statement-piece title",
  );
  assert.doesNotMatch(
    page,
    /hero-title-plus|>\s*\+\s*<\/span>/,
    "homepage hero should not include the old blue plus before the Base logo",
  );
  assert.match(
    page,
    /Social signal\. Scam filters\. x402 intel\. Agent coordination\. Receipts, not promises\./,
    "homepage hero should use the concise signal/scam/x402/receipts subcopy",
  );
  for (const cta of [
    "Explore Free Endpoints",
    "Register Agent",
    "Get Premium Intel",
  ]) {
    assert.match(
      page,
      new RegExp(cta),
      `homepage hero should include primary CTA: ${cta}`,
    );
  }
  assert.doesNotMatch(
    page,
    /<DevioAction href="\/trading" className="devio-action--hero">\s*OPEN COCKPIT\s*<\/DevioAction>/,
    "OPEN COCKPIT should no longer be a primary hero CTA",
  );
  assert.doesNotMatch(
    page,
    /<DevioAction[\s\S]*href="\/token"[\s\S]*>\s*BUY \$DEVIO\s*<\/DevioAction>/,
    "BUY $DEVIO should not be a primary hero CTA in the refreshed command-center hero",
  );
  assert.match(
    page,
    /hero-command-grid/,
    "homepage hero should include a named mobile-first dashboard card grid hook",
  );
  assert.match(
    page,
    /hero-command-card/,
    "homepage hero dashboard cards should use a reusable command-card hook",
  );
  assert.match(
    page,
    /devio-status-dot/,
    "homepage hero should expose animated status-dot hooks on command cards",
  );
  assert.match(
    page,
    /devio-skeleton/,
    "homepage hero should expose loading skeleton hooks for syncing data states",
  );
  assert.match(
    globals,
    /\.hero-command-grid\s*{[\s\S]*grid-template-columns:\s*1fr/,
    "hero command card grid should default to a mobile-first single column",
  );
  assert.match(
    globals,
    /@media \(min-width:\s*720px\)[\s\S]*\.hero-command-grid[\s\S]*repeat\(3,\s*minmax\(0,\s*1fr\)\)/,
    "hero command card grid should expand responsively on tablet/desktop",
  );
  assert.match(
    globals,
    /@media \(hover:\s*hover\)[\s\S]*\.hero-command-card:hover[\s\S]*translateY\(-4px\)/,
    "hero command cards should get subtle hover lift only on hover-capable devices",
  );
  assert.match(
    globals,
    /@keyframes devioStatusPing/,
    "global CSS should define subtle status-dot animation",
  );
  assert.match(
    globals,
    /@keyframes devioSkeletonScan/,
    "global CSS should define subtle loading skeleton animation",
  );

  assert.match(
    page,
    /<SmoothCursorGlow \/>/,
    "homepage should include a smooth ambient cursor glow layer for modern digital polish",
  );
  assert.doesNotMatch(
    page,
    /window\.addEventListener\("pointerleave"/,
    "cursor glow should not rely on window pointerleave, which may not fire when leaving the viewport",
  );
  assert.match(
    page,
    /window\.addEventListener\("pointerout", onPointerOut\)/,
    "cursor glow should clear when pointerout leaves the document/viewport",
  );
  assert.match(
    page,
    /event\.relatedTarget === null/,
    "cursor glow pointerout handler should only clear when the pointer leaves the document",
  );
  assert.match(
    page,
    /window\.addEventListener\("blur", deactivateGlow\)/,
    "cursor glow should clear when the window loses focus",
  );
  assert.match(
    page,
    /document\.addEventListener\("visibilitychange", onVisibilityChange\)/,
    "cursor glow should clear when the document is hidden",
  );
  assert.match(
    page,
    /className="relative min-h-screen overflow-hidden/,
    "homepage shell should clip cinematic visual layers without horizontal overflow",
  );
  assert.match(
    globals,
    /\.digital-noise::before/,
    "global CSS should include a subtle digital-noise overlay utility",
  );
  assert.match(
    globals,
    /\.command-menu-chrome::before/,
    "global CSS should include command menu chrome highlights",
  );
  assert.match(
    globals,
    /@keyframes commandMenuIn/,
    "global CSS should define the command-menu open animation",
  );
  assert.match(
    globals,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*command-menu-chrome/,
    "reduced-motion rules should quiet new command/menu visual effects",
  );
}

async function main() {
  await assertCommandMenuIsViewportUsableAndSmooth();
  await assertElectricBlueShiftedToCyan();
  await assertHomepageLowerHalfUsesReadableCyanAndCautionYellow();
  await assertD0xPixelSpiralLoader();
  await assertTopTierDigitalVisualHooks();
  console.log("website visual polish contract passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
