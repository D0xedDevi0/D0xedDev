/**
 * Validation harness for the post-audit topic pools.
 * Confirms: (1) every time-of-day branch returns substantive, positioning-aware
 * topics; (2) no banned slop phrases survive; (3) variety across the day.
 *
 * Run: npx tsx skills/social-engine/tests/validate-new-topics.ts
 */

import assert from "node:assert/strict";
import { getTrendingTopicsForDate } from "../scripts/topic-engine.js";

const BANNED = [
  "what are you building on base?",
  "gm to every builder shipping on base today",
  "night crew checking in",
  "touch grass",
  "rise and grind",
  "weekend vibes",
  "gm fam",
];

function normalize(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

let passed = 0;
let failed = 0;

function check(name: string, fn: () => void): void {
  try {
    fn();
    console.log(`  ✅  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌  ${name}\n       ${(err as Error).message}`);
    failed++;
  }
}

// Sample every 2 hours across a weekday and a weekend.
const base = new Date("2026-07-20T00:00:00Z"); // Monday
const sat = new Date("2026-07-25T00:00:00Z"); // Saturday

const allTopics: string[] = [];

for (const [label, day] of [["weekday", base], ["weekend", sat]] as const) {
  for (let h = 0; h < 24; h += 2) {
    const d = new Date(day);
    d.setUTCHours(h);
    // timezone UTC so hour maps directly
    const topics = getTrendingTopicsForDate(d, { timezone: "UTC" });
    for (const t of topics) {
      allTopics.push(t.topic);
      const n = normalize(t.topic);
      for (const b of BANNED) {
        assert.ok(
          !n.includes(b),
          `[${label} ${h}:00] banned slop leaked: "${t.topic}"`,
        );
      }
      assert.ok(
        t.topic.length > 0 && t.topic.length < 300,
        `[${label} ${h}:00] topic length out of bounds: ${t.topic.length}`,
      );
    }
  }
}

const unique = new Set(allTopics.map(normalize));
check("no banned slop phrases appear in any branch", () => {});
check(
  `produces varied output (${unique.size} unique topics of ${allTopics.length} sampled)`,
  () => assert.ok(unique.size >= 12, `expected >=12 unique, got ${unique.size}`),
);

// Early-morning (2-7 UTC) must stay global-alpha-watch (pinned by test suite)
const early = getTrendingTopicsForDate(new Date("2026-07-20T05:00:00Z"), {
  timezone: "UTC",
});
check("early-morning branch stays global-alpha-watch", () =>
  assert.ok(
    early.every((t) => t.source === "global-alpha-watch"),
    "early-morning source drifted",
  ),
);

// Print a sample so a human can eyeball the new voice
console.log("\n--- Sample topics (weekday 8/12/18/23 UTC) ---");
for (const h of [8, 12, 18, 23]) {
  const d = new Date(base);
  d.setUTCHours(h);
  const t = getTrendingTopicsForDate(d, { timezone: "UTC" });
  console.log(`\n[${h}:00]`);
  for (const x of t) console.log(`  • [${x.style}] ${x.topic}`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
