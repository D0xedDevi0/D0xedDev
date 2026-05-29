import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";

async function read(path: string) {
  return readFile(path, "utf-8");
}

function assertContainsAll(source: string, needles: string[], context: string) {
  for (const needle of needles) {
    assert.ok(source.includes(needle), `${context} should include ${needle}`);
  }
}

async function assertAgentAuraComponentContract() {
  const aura = await read("app/components/AgentAura.tsx");

  assert.match(
    aura,
    /export\s+type\s+AgentAuraTone\s*=\s*"blue"\s*\|\s*"green"\s*\|\s*"orange"\s*\|\s*"red"/,
    "AgentAura should expose the live-status tone contract",
  );
  assert.match(
    aura,
    /export\s+default\s+function\s+AgentAura/,
    "AgentAura should be a reusable default-exported component",
  );
  assert.match(
    aura,
    /data-agent-aura/,
    "AgentAura should expose a stable data-agent-aura hook for smoke tests",
  );
  assert.match(
    aura,
    /aria-label=["']D0xedDev Agent Aura["']/,
    "AgentAura visual should be labelled for assistive tech",
  );
  assertContainsAll(
    aura,
    ["BASE", "SOCIAL", "INTEL", "TRADING"],
    "AgentAura orbit modules",
  );
  assert.match(
    aura,
    /<svg[\s\S]*<line[\s\S]*<circle/,
    "AgentAura should use lightweight SVG topology lines/nodes, not a blank glow",
  );
  assert.doesNotMatch(
    aura,
    /<canvas|three|webgl/i,
    "AgentAura PR A should stay CSS/SVG-only; WebGL can be progressive later",
  );
}

async function assertBaseSignalFieldContract() {
  const signal = await read("app/components/BaseSignalField.tsx");

  assert.match(
    signal,
    /export\s+default\s+function\s+BaseSignalField/,
    "BaseSignalField should be a reusable default-exported component",
  );
  assert.match(
    signal,
    /aria-hidden=["']true["']/,
    "BaseSignalField should be decorative and hidden from assistive tech",
  );
  assert.match(
    signal,
    /base-signal-field/,
    "BaseSignalField should use the global signal-field motion utility",
  );
  assertContainsAll(
    signal,
    ["8453", "SOCIAL", "x402", "RISK", "PAPER SAFE", "SYNC", "BASE", "AGENT"],
    "BaseSignalField labels",
  );
  assert.doesNotMatch(
    signal,
    /<canvas|three|webgl/i,
    "BaseSignalField PR A should stay CSS/SVG-only; WebGL can be progressive later",
  );
}

async function assertHomepageWiresHeroHook() {
  const page = await read("app/page.tsx");

  assert.match(
    page,
    /import\s+AgentAura,\s*\{\s*type\s+AgentAuraTone\s*\}/,
    "Home should import AgentAura and its tone contract",
  );
  assert.match(
    page,
    /import\s+BaseSignalField\s+from\s+["']@\/app\/components\/BaseSignalField["']/,
    "Home should import BaseSignalField",
  );
  assert.match(
    page,
    /const\s+auraTone:\s*AgentAuraTone\s*=\s*useMemo/,
    "Home should derive Agent Aura tone from live status with useMemo",
  );
  assert.match(
    page,
    /<BaseSignalField\s*\/?>/,
    "Hero should render the Base Signal Field in the first viewport",
  );
  assert.match(
    page,
    /<AgentAura[\s\S]*tone=\{auraTone\}/,
    "Hero card should render AgentAura with the live status tone",
  );
  assert.match(
    page,
    /Agent Aura|Base Signal Field/,
    "Homepage source should name the signature visual hooks for maintainability",
  );
}

async function assertGlobalMotionAndReducedMotion() {
  const globals = await read("app/globals.css");

  assertContainsAll(
    globals,
    [
      ".agent-aura",
      ".agent-aura__ring",
      ".agent-aura__module",
      ".base-signal-field",
      ".base-signal-field__label",
      "@keyframes agentAuraOrbit",
      "@keyframes agentAuraPulse",
      "@keyframes baseSignalDrift",
    ],
    "global hero aura/signal CSS",
  );
  assert.match(
    globals,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.agent-aura[\s\S]*\.base-signal-field/,
    "reduced-motion block should explicitly cover Agent Aura and Base Signal Field",
  );
}

async function assertHeroActionHitTargetsDoNotDependOnTailwindPadding() {
  const primitives = await read("app/components/DevioPrimitives.tsx");
  const globals = await read("app/globals.css");
  const page = await read("app/page.tsx");

  assert.match(
    primitives,
    /devio-action/,
    "DevioAction should expose a stable CSS hook for action hit-target fallback styles",
  );
  assert.match(
    globals,
    /\.devio-action\s*\{[\s\S]*padding:\s*var\(--devio-action-py/,
    "DevioAction should have direct CSS padding so CTAs keep touch-sized hit targets even if generated utility CSS changes",
  );
  assert.match(
    globals,
    /\.devio-action--hero\s*\{[\s\S]*--devio-action-px:\s*2\.25rem[\s\S]*--devio-action-py:\s*1rem/,
    "Homepage hero CTAs should have a direct large-hit-target modifier",
  );
  assert.match(
    page,
    /Code\.[\s\S]*Culture\.[\s\S]*BASE_LOGO_URL[\s\S]*hero-title-base-period/,
    "Homepage should keep the Code. Culture. Base logo + white period statement title",
  );
  assert.doesNotMatch(
    page,
    /hero-title-plus|>\s*\+\s*<\/span>/,
    "Homepage statement title should remove the old blue plus",
  );
  assert.match(
    page,
    /className=["']devio-action--hero["']/,
    "Homepage hero CTAs should use the direct large-hit-target modifier",
  );
}

async function assertPackageScript() {
  const pkg = JSON.parse(await read("package.json")) as {
    scripts?: Record<string, string>;
  };
  assert.equal(
    pkg.scripts?.["test:homepage-hero-aura"],
    "npx tsx scripts/test-homepage-hero-aura-contract.ts",
    "package.json should expose a focused homepage hero aura contract test",
  );
}

async function main() {
  await assertAgentAuraComponentContract();
  await assertBaseSignalFieldContract();
  await assertHomepageWiresHeroHook();
  await assertGlobalMotionAndReducedMotion();
  await assertHeroActionHitTargetsDoNotDependOnTailwindPadding();
  await assertPackageScript();
  console.log("homepage hero Agent Aura contract checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
