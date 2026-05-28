import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { ok, match, doesNotMatch } from "node:assert/strict";

const files = {
  component: "app/components/PremiumInteractionLayer.tsx",
  primitives: "app/components/DevioPrimitives.tsx",
  bento: "app/components/CommandBentoCard.tsx",
  page: "app/page.tsx",
  globals: "app/globals.css",
  adminPage: "app/admin/page.tsx",
  adminSocialPage: "app/admin/social/page.tsx",
  packageJson: "package.json",
};

function assertExists(path: string) {
  ok(existsSync(path), `${path} should exist`);
}

async function read(path: string) {
  assertExists(path);
  return readFile(path, "utf8");
}

async function assertPremiumLayerComponent() {
  const component = await read(files.component);

  match(
    component,
    /export default function PremiumInteractionLayer|export default PremiumInteractionLayer/,
    "PremiumInteractionLayer should default export the Phase 4 homepage interaction primitive",
  );
  match(
    component,
    /data-premium-interaction-layer/,
    "premium layer needs a stable browser QA hook",
  );
  match(
    component,
    /data-cursor-ring/,
    "premium layer should render a custom cursor ring hook",
  );
  match(
    component,
    /data-cursor-trail/,
    "premium layer should render a cursor trail/glow hook",
  );
  match(
    component,
    /prefers-reduced-motion:\s*reduce|matchMedia\([`'"]\(prefers-reduced-motion:\s*reduce\)/,
    "premium interactions must disable for reduced-motion users",
  );
  match(
    component,
    /matchMedia\([`'"]\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/,
    "custom cursor and magnetic effects should be desktop/fine-pointer only",
  );
  match(
    component,
    /querySelectorAll\([`'"]\[data-magnetic-target\]/,
    "premium layer should discover magnetic targets via data-magnetic-target hooks",
  );
  match(
    component,
    /requestAnimationFrame/,
    "premium pointer effects should be rAF-throttled instead of doing layout work on every pointer event",
  );
  match(
    component,
    /pointermove/,
    "premium layer should listen to pointer movement only after capability gates pass",
  );
  doesNotMatch(
    component,
    /from\s+["'](?:three|@react-three\/fiber|@react-three\/drei|gsap|lenis)["']/i,
    "Phase 4 should stay native and dependency-light: no Three/R3F/GSAP/Lenis imports",
  );
}

async function assertMagneticHooks() {
  const primitives = await read(files.primitives);
  const bento = await read(files.bento);
  const page = await read(files.page);
  const adminSocial = await read(files.adminSocialPage);

  match(
    primitives,
    /magnetic\s*=\s*false/,
    "DevioAction should keep premium magnetism opt-in instead of enabling it for every shared button",
  );
  match(
    bento,
    /data-magnetic-target/,
    "CommandBentoCard links should expose data-magnetic-target for hover physics",
  );
  match(
    primitives,
    /data-magnetic-target=\{magnetic \? true : undefined\}/,
    "DevioAction should only expose magnetic hooks when homepage consumers opt in",
  );
  match(
    primitives,
    /data-premium-intensity=\{\s*magnetic \? \(variant === "primary" \? "strong" : "soft"\) : undefined\s*\}/,
    "DevioAction should label magnetic intensity only for opted-in premium interactions",
  );
  match(
    page,
    /<DevioAction[\s\S]*magnetic/,
    "homepage CTA wiring should opt into DevioAction magnetic hooks explicitly",
  );
  doesNotMatch(
    adminSocial,
    /<DevioAction[\s\S]*magnetic/,
    "admin shared-button usage must not opt into premium magnetic hooks",
  );
}

async function assertHomepageOnlyWiring() {
  const page = await read(files.page);
  const admin = await read(files.adminPage);
  const adminSocial = await read(files.adminSocialPage);

  match(
    page,
    /import PremiumInteractionLayer from "@\/app\/components\/PremiumInteractionLayer"/,
    "homepage should import PremiumInteractionLayer",
  );
  match(
    page,
    /<PremiumInteractionLayer\s*\/?>/,
    "homepage should render the premium interaction layer",
  );
  match(
    page,
    /phase 4\s*\/\s*premium interaction system/i,
    "homepage should label the Phase 4 premium interaction section clearly",
  );
  doesNotMatch(
    admin + adminSocial,
    /PremiumInteractionLayer|data-premium-interaction-layer|data-cursor-ring/,
    "admin routes must not import/render the premium cursor layer",
  );
}

async function assertCssAndPackage() {
  const globals = await read(files.globals);
  const pkg = JSON.parse(await read(files.packageJson)) as {
    scripts?: Record<string, string>;
  };

  for (const className of [
    "premium-interaction-layer",
    "premium-interaction-layer__cursor",
    "premium-interaction-layer__trail",
    "premium-orbit-stage",
    "premium-orbit-stage__rail",
    "premium-orbit-stage__node",
    "premium-interaction-card",
  ]) {
    match(
      globals,
      new RegExp(`\\.${className}\\b`),
      `globals.css should define .${className}`,
    );
  }

  match(
    globals,
    /@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)[\s\S]*data-magnetic-target/,
    "magnetic hover polish should be gated to hover/fine pointer devices",
  );
  match(
    globals,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*(premium-interaction-layer|premium-orbit-stage)/,
    "reduced-motion CSS should disable premium cursor/orbit movement",
  );
  match(
    globals,
    /@media\s*\(hover:\s*none\)|@media\s*\(pointer:\s*coarse\)/,
    "touch devices should get a static, no-cursor premium fallback",
  );
  ok(
    pkg.scripts?.["test:phase4-premium-interactions"] ===
      "npx tsx scripts/test-phase4-premium-interactions-contract.ts",
    "package.json should expose npm run test:phase4-premium-interactions",
  );
}

async function main() {
  await assertPremiumLayerComponent();
  await assertMagneticHooks();
  await assertHomepageOnlyWiring();
  await assertCssAndPackage();
  console.log("Phase 4 premium interaction contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
