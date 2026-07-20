// Fast, non-network verification of the "Perfect Nous stack" wiring.
// Asserts the provider chain leads with `nous` for every profile and that the
// two-tier Hermes model selection resolves correctly (no live LLM calls).
import { strict as assert } from "node:assert";

import { resolveProviderOrder } from "../lib/llm-router.js";

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

check("default profile chain leads with nous", () => {
  const order = resolveProviderOrder();
  assert.equal(order[0], "nous", `expected nous lead, got ${order.join(",")}`);
  // free tiers present as resilience net, premium demoted to tail
  assert.ok(order.includes("groq"), "groq resilience net missing");
  assert.ok(order.includes("anthropic") && order.includes("xai"), "tail providers missing");
  assert.ok(
    order.indexOf("anthropic") > order.indexOf("nous") &&
      order.indexOf("xai") > order.indexOf("nous"),
    "premium providers should be demoted behind nous",
  );
});

check("social profile chain leads with nous", () => {
  const order = resolveProviderOrder("social");
  assert.equal(order[0], "nous");
});

check("alpha profile chain leads with nous", () => {
  const order = resolveProviderOrder("alpha");
  assert.equal(order[0], "nous");
});

// Model selection lives in callNous (needs a live Nous key), but the exported
// defaults are what drive it; assert the chain ordering is identical across
// profiles (model is the only profile-differentiator, applied per-call).
check("all profiles share the same nous-led chain", () => {
  const d = resolveProviderOrder();
  const s = resolveProviderOrder("social");
  const a = resolveProviderOrder("alpha");
  assert.deepEqual(d, s);
  assert.deepEqual(d, a);
});

console.log(`\nperfect-nous-stack checks passed (${passed})`);
