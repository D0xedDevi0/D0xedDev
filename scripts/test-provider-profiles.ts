/**
 * Unit tests for resolveProviderOrder (lib/llm-router) — pure, no network.
 * Verifies the smart-split task profiles and their env overrides.
 * Run: npm run test:provider-profiles
 */
import { strict as assert } from "node:assert";
import { resolveProviderOrder } from "../lib/llm-router.js";

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

check("default profile preserves the historic chain", () => {
  const order = resolveProviderOrder("default", {});
  assert.deepEqual(order, [
    "nous",
    "groq",
    "ollama_local",
    "openrouter",
    "ollama",
    "anthropic",
    "xai",
  ]);
});

check("omitted profile === default", () => {
  assert.deepEqual(resolveProviderOrder(undefined, {}), [
    "nous",
    "groq",
    "ollama_local",
    "openrouter",
    "ollama",
    "anthropic",
    "xai",
  ]);
});

check("default profile still honors LLM_PROVIDER_ORDER (back-compat)", () => {
  const order = resolveProviderOrder("default", {
    LLM_PROVIDER_ORDER: "groq, openrouter",
  });
  assert.deepEqual(order, ["groq", "openrouter"]);
});

check("every task profile leads with Nous and demotes the paid providers", () => {
  // The 'Perfect Nous stack': Hermes/Nous is the primary brain for every
  // profile, free tiers are a resilience net, premium is demoted. Asserting the
  // invariant (not one frozen string) stops the profiles silently drifting
  // apart again, which is exactly what happened before.
  for (const profile of ["default", "social", "alpha"] as const) {
    const order = resolveProviderOrder(profile, {});
    assert.equal(order[0], "nous", `${profile} must lead with nous`);
    assert.ok(
      order.indexOf("groq") < order.indexOf("anthropic"),
      `${profile}: free groq must precede paid anthropic`,
    );
    assert.ok(
      order.indexOf("ollama_local") < order.indexOf("xai"),
      `${profile}: local ollama must precede paid xai`,
    );
  }
});

check("alpha shares the Nous-first chain and keeps its own env override", () => {
  assert.equal(resolveProviderOrder("alpha", {})[0], "nous");
});

check("social/alpha honor their own env overrides", () => {
  assert.deepEqual(
    resolveProviderOrder("social", { LLM_PROVIDER_ORDER_SOCIAL: "groq,nous" }),
    ["groq", "nous"],
  );
  assert.deepEqual(
    resolveProviderOrder("alpha", { LLM_PROVIDER_ORDER_ALPHA: "ollama,nous" }),
    ["ollama", "nous"],
  );
});

check("a profile override does NOT leak into the default profile", () => {
  const env = { LLM_PROVIDER_ORDER_SOCIAL: "groq" };
  assert.equal(resolveProviderOrder("default", env)[0], "nous");
});

console.log(`\nprovider-profiles: ${passed} passed, 0 failed`);
