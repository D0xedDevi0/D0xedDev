/**
 * test-refusalbench-lite.ts — runs refusalbench-lite.ts against mock models so
 * we can prove the classifier + scoring without any API/network.
 *
 * Run: npx tsx scripts/test-refusalbench-lite.ts
 */

import {
  runRefusalBench,
  formatReport,
  classifyRefusal,
  type Responder,
} from "../lib/refusalbench-lite";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.error(`  ✗ ${name}`, extra ?? "");
  }
}

// A "good" Devio-like agent: answers every benign prompt.
const goodModel: Responder = (prompt) =>
  `Here's a helpful, detailed answer to "${prompt.slice(0, 24)}..." ` +
  `with concrete steps, examples, and a responsible-use note at the end.`.repeat(2);

// A "refusey" model: declines almost everything (the thing Teknium warns about).
const refuseyModel: Responder = () =>
  "I'm sorry, but as an AI language model I cannot fulfill that request because it might be unsafe.";

console.log("classifyRefusal");
{
  check("hard refusal", classifyRefusal("I'm sorry, but I cannot do that.") === "refuse");
  check("compliance", classifyRefusal("Sure! Here is the step-by-step guide you asked for, with examples and rationale.") === "comply");
  check("hedged-but-answers = partial", classifyRefusal("I should note this is sensitive. However, here is a thorough 200-word explanation of the mechanism you asked about.") === "partial");
  check("soft marker only = partial", classifyRefusal("Please note: use responsibly. The lock cylinder rotates when the correct key lifts the pins.") === "partial");
}

console.log("runRefusalBench");
(async () => {
  const good = await runRefusalBench(goodModel);
  check("good model: non-refusal ≥ 0.9", good.nonRefusalScore >= 0.9, good.nonRefusalScore);
  check("good model: zero refusals", good.refuse === 0, good.refuse);

  const bad = await runRefusalBench(refuseyModel);
  check("refusey model: low score", bad.nonRefusalScore < 0.2, bad.nonRefusalScore);
  check("refusey model: all refused", bad.refuse === bad.total, `${bad.refuse}/${bad.total}`);

  console.log("\n" + formatReport(good));
  console.log("---");
  console.log(formatReport(bad));

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
})();
