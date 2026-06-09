/**
 * Unit test for the shared classname combiner (app/lib/cx.ts), extracted from
 * six duplicate inline definitions. Run: npm run test:cx
 */
import { strict as assert } from "node:assert";
import { cx } from "../app/lib/cx";

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

check("joins truthy class names with a single space", () => {
  assert.equal(cx("a", "b", "c"), "a b c");
});

check("drops falsy values (false / null / undefined / empty string)", () => {
  assert.equal(cx("a", false, null, undefined, "", "b"), "a b");
});

check("returns an empty string when nothing is truthy", () => {
  assert.equal(cx(), "");
  assert.equal(cx(false, null, undefined, ""), "");
});

console.log(`\ncx: ${passed} passed, 0 failed`);
