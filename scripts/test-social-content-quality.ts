import { strict as assert } from "node:assert";

import {
  isReplyTooRepetitive,
  summarizeRecentReplyPhrases,
  validateSocialTextQuality,
} from "../skills/social-engine/scripts/social-quality.js";
import {
  normalizeReplyText,
  normalizeTweetText,
  normalizeTweetTextWithTerminalSignalFallback,
} from "../skills/social-engine/scripts/content-generator.js";

function test(name: string, fn: () => void): void {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (err) {
    console.error(`not ok - ${name}`);
    throw err;
  }
}

test("tweet normalization rejects dangling fragments instead of posting partial copy", () => {
  assert.equal(
    normalizeTweetText("Good morning, Based morning 🟦 Coffee’s hitting,"),
    null,
  );
  assert.equal(
    normalizeTweetText("Weekly reset 🟦 Sunday night coffee, charts"),
    null,
  );
  assert.equal(
    normalizeTweetText("Base builders — what’s shipping before"),
    null,
  );
});

test("tweet normalization rejects over-length copy instead of truncating with ellipsis", () => {
  const long = `${"Base builders are shipping real products with clean signal today. ".repeat(7)}🟦`;
  assert.ok(long.length > 280);
  assert.equal(normalizeTweetText(long), null);
});

test("tweet normalization accepts complete natural posts under the X limit", () => {
  const text =
    "Sunday night reset: ship one useful thing, protect your wallet, and gas up a real Base builder before the timeline gets loud. 🟦";
  assert.equal(normalizeTweetText(text), text);
});

test("reply normalization keeps complete replies but rejects fragments", () => {
  assert.equal(
    normalizeReplyText(
      "Reply: Yooo appreciate you fam — clean signal, no filler. 🟦",
    ),
    "Yooo appreciate you fam — clean signal, no filler. 🟦",
  );
  assert.equal(normalizeReplyText("Yooo appreciate you fam —"), null);
});

test("recent phrase summary highlights repeated phrasing to avoid", () => {
  const recent = [
    "Base-blue cyberpunk agents got that boot sequence energy. Run it back loud 🟦",
    "That Base-blue boot sequence hit like a midnight deploy. Timeline loaded 😎",
    "Appreciate you fam — Base-blue, zero fluff, all signal.",
  ];
  const summary = summarizeRecentReplyPhrases(recent);
  assert.ok(summary.includes("base-blue"));
  assert.ok(summary.includes("boot sequence"));
});

test("reply repetition guard blocks overused recent phrases and near-duplicates", () => {
  const recent = [
    "HELLOOO fam 😎🟦 Cyberpunk Grok on Base-blue frequencies is the exact signal—clean hook, agent energy, no filler. Run it back loud.",
    "Yooo appreciate you fam — Base-blue cyberpunk agents got that late-night build log turned movie trailer energy. We run it back cleaner + louder 🟦😎",
    "Yessir, that Base-blue boot sequence hit like a mainnet deploy at midnight — crisp cuts, no filler, pure signal. Run it back and let the timeline load in 🟦😎",
  ];

  assert.equal(
    isReplyTooRepetitive(
      "Base-blue boot sequence is pure signal. Run it back loud 🟦",
      recent,
    ).repetitive,
    true,
  );
  assert.equal(
    isReplyTooRepetitive(
      "Appreciate the tag — this has that late-night build-room voltage. Keep the cut sharp and let the next drop breathe. 🟦",
      recent,
    ).repetitive,
    false,
  );
});

test("terminal signal fallback only repairs complete missing-terminal posts", () => {
  assert.equal(
    normalizeTweetText("Based builders keep shipping receipts"),
    null,
  );
  assert.equal(
    normalizeTweetTextWithTerminalSignalFallback(
      "Based builders keep shipping receipts",
    ),
    "Based builders keep shipping receipts. 🟦",
  );
});

test("terminal signal fallback refuses too-few-word fragments from live windows", () => {
  assert.equal(
    normalizeTweetTextWithTerminalSignalFallback(
      "Good morning, Based morning 🟦",
    ),
    null,
  );
  assert.equal(normalizeTweetTextWithTerminalSignalFallback("gm base"), null);
});

test("terminal signal fallback refuses overlong drafts instead of appending past the limit", () => {
  const overlong = `${"Base ".repeat(70)}builders`;

  assert.equal(normalizeTweetTextWithTerminalSignalFallback(overlong), null);
});

test("quality validator reports explicit reasons for blocked copy", () => {
  const result = validateSocialTextQuality(
    "Weekly reset 🟦 Sunday night coffee, charts",
    { maxLength: 280 },
  );
  assert.equal(result.ok, false);
  assert.equal(result.reason, "dangling_tail");
});

console.log("social content quality checks passed");
