import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { ok, match, doesNotMatch } from "node:assert/strict";

const files = {
  component: "app/components/DevioNeuralCore.tsx",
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

async function assertNeuralCoreComponent() {
  const component = await read(files.component);

  match(
    component,
    /export default function DevioNeuralCore|export default DevioNeuralCore/,
    "DevioNeuralCore should default export the homepage-only Phase 3 primitive",
  );
  match(
    component,
    /data-devio-neural-core/,
    "DevioNeuralCore needs a stable browser QA hook",
  );
  match(
    component,
    /data-neural-core-fallback/,
    "DevioNeuralCore should render a static fallback layer",
  );
  match(
    component,
    /aria-hidden=\{true\}|aria-hidden="true"/,
    "decorative neural-core WebGL/fallback layers should be aria-hidden",
  );
  match(
    component,
    /getContext\(["']webgl2?["']/,
    "Phase 3 prototype should use native progressive WebGL without pulling heavy dependencies",
  );
  match(
    component,
    /prefers-reduced-motion:\s*reduce|matchMedia\([`'"]\(prefers-reduced-motion:\s*reduce\)/,
    "DevioNeuralCore should gate animation for reduced-motion users",
  );
  match(
    component,
    /innerWidth\s*<\s*768|matchMedia\([`'"]\(max-width:\s*767px\)/,
    "DevioNeuralCore should avoid WebGL enhancement on mobile-sized viewports",
  );
  match(
    component,
    /hardwareConcurrency|deviceMemory/,
    "DevioNeuralCore should include a low-power device gate",
  );
  match(
    component,
    /requestAnimationFrame/,
    "WebGL enhancement should animate only when the progressive gate allows it",
  );
  doesNotMatch(
    component,
    /from\s+["'](?:three|@react-three\/fiber|@react-three\/drei|gsap|lenis)["']/i,
    "Phase 3 prototype should stay dependency-light: no Three/R3F/GSAP/Lenis imports yet",
  );
}

async function assertHomepageOnlyWiring() {
  const page = await read(files.page);
  const admin = await read(files.adminPage);
  const adminSocial = await read(files.adminSocialPage);

  match(
    page,
    /import DevioNeuralCore from "@\/app\/components\/DevioNeuralCore"/,
    "homepage should import DevioNeuralCore",
  );
  match(
    page,
    /<DevioNeuralCore\s*\/?>/,
    "homepage should render the Phase 3 neural core",
  );
  match(
    page,
    /phase 3\s*\/\s*devio neural core/i,
    "homepage should label the Phase 3 neural core section clearly",
  );
  doesNotMatch(
    admin + adminSocial,
    /DevioNeuralCore|data-devio-neural-core|getContext\(["']webgl/i,
    "admin routes must not import or render the neural-core WebGL prototype",
  );
}

async function assertCssAndPackage() {
  const globals = await read(files.globals);
  const pkg = JSON.parse(await read(files.packageJson)) as {
    scripts?: Record<string, string>;
  };

  for (const className of [
    "devio-neural-core",
    "devio-neural-core__fallback",
    "devio-neural-core__canvas",
    "devio-neural-core__node",
    "devio-neural-core__orbit",
    "devio-neural-core__readout",
  ]) {
    match(
      globals,
      new RegExp(`\\.${className}\\b`),
      `globals.css should define .${className}`,
    );
  }

  match(
    globals,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.devio-neural-core/,
    "reduced-motion CSS should quiet neural-core movement",
  );
  match(
    globals,
    /@media\s*\(max-width:\s*767px\)[\s\S]*\.devio-neural-core/,
    "mobile CSS should keep the neural core lightweight and readable",
  );
  ok(
    pkg.scripts?.["test:phase3-neural-core"] ===
      "npx tsx scripts/test-phase3-neural-core-contract.ts",
    "package.json should expose npm run test:phase3-neural-core",
  );
}

async function main() {
  await assertNeuralCoreComponent();
  await assertHomepageOnlyWiring();
  await assertCssAndPackage();
  console.log("Phase 3 DEVIO neural core contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
