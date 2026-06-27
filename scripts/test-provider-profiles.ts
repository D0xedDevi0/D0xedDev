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
    "ollama",
    "nous",
    "groq",
    "openrouter",
    "ollama_local",
    "anthropic",
    "xai",
  ]);
});

check("omitted profile === default", () => {
  assert.deepEqual(resolveProviderOrder(undefined, {}), [
    "ollama",
    "nous",
    "groq",
    "openrouter",
    "ollama_local",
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

check("social leads with free/cheap, non-thinking models", () => {
  const order = resolveProviderOrder("social", {});
  assert.equal(order[0], "groq");
  assert.equal(order[1], "openrouter");
  // GLM cloud is present but demoted well below the free/cheap tiers.
  assert.ok(order.indexOf("ollama") > order.indexOf("groq"));
});

check("alpha leads with GLM-5.2 (ollama cloud)", () => {
  const order = resolveProviderOrder("alpha", {});
  assert.equal(order[0], "ollama");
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
  assert.equal(resolveProviderOrder("default", env)[0], "ollama");
});

console.log(`\nprovider-profiles: ${passed} passed, 0 failed`);
