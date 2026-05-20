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
  assert.doesNotMatch(
    globals,
    /#0000ff|rgba\(0,\s*0,\s*255/i,
    "global CSS should not render pure #0000ff text/grid glow; use cyan/Base-blue blends instead",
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
  const primitives = await readFile("app/components/DevioPrimitives.tsx", "utf-8");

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

async function assertTopTierDigitalVisualHooks() {
  const page = await readFile("app/page.tsx", "utf-8");
  const globals = await readFile("app/globals.css", "utf-8");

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
  await assertTopTierDigitalVisualHooks();
  console.log("website visual polish contract passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
