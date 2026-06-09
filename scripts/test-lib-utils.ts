/**
 * Unit tests for the shared utils extracted during the consolidation pass:
 *   - app/lib/clamp.ts        (was duplicated in 2 modules)
 *   - app/lib/clean-string.ts (was duplicated byte-for-byte in 3 modules)
 *
 * Run: npm run test:lib-utils
 */
import { strict as assert } from "node:assert";
import { clamp } from "../app/lib/clamp";
import { cleanString } from "../app/lib/clean-string";

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

check("clamp returns the value when within range", () => {
  assert.equal(clamp(5, 0, 10), 5);
});

check("clamp bounds below min and above max", () => {
  assert.equal(clamp(-3, 0, 10), 0);
  assert.equal(clamp(99, 0, 10), 10);
});

check("clamp is order-independent when min and max are swapped", () => {
  assert.equal(clamp(5, 10, 0), 5);
  assert.equal(clamp(-3, 10, 0), 0);
  assert.equal(clamp(99, 10, 0), 10);
});

check("cleanString trims real strings", () => {
  assert.equal(cleanString("  hi  "), "hi");
  assert.equal(cleanString("yo"), "yo");
});

check("cleanString coerces non-strings to an empty string", () => {
  assert.equal(cleanString(42), "");
  assert.equal(cleanString(null), "");
  assert.equal(cleanString(undefined), "");
  assert.equal(cleanString({}), "");
});

console.log(`\nlib-utils: ${passed} passed, 0 failed`);
