/**
 * Local dry-run of the upcoming lane slots using the REAL pipeline
 * (topic-engine -> social-strategy -> content-generator prompt assembly).
 *
 * IMPORTANT: this script NEVER posts. generateTweet() is only invoked to show
 * what the engine would hand the LLM; with no LLM key in this container it
 * returns the built-in DRY_RUN deterministic fallback (clearly labelled).
 *
 * Correct ET instants for today (Sat Jul 19, EDT = UTC-4):
 *   Project2   20:30 ET Sat = 2026-07-20T00:30Z
 *   Alpha2     22:30 ET Sat = 2026-07-20T02:30Z
 *   LateAlpha  00:30 ET Sun = 2026-07-20T04:30Z
 * NOTE: 00:30 ET Sunday is still < 02:00 local => degen_pulse (per inferSlotKey).
 */

import { getTrendingTopicsForDate } from "../scripts/topic-engine.js";
import {
  resolveScheduleContext,
  inferScheduleBrief,
  buildSchedulePromptContext,
} from "../scripts/social-strategy.js";
import { buildTweetPromptContext, generateTweet } from "../scripts/content-generator.js";

const TZ = "America/New_York";

const slots = [
  { label: "Project2  (20:30 ET Sat)", utc: "2026-07-20T00:30:00Z" },
  { label: "Alpha2    (22:30 ET Sat)", utc: "2026-07-20T02:30:00Z" },
  { label: "LateAlpha (00:30 ET Sun)", utc: "2026-07-20T04:30:00Z" },
];

async function main(): Promise<void> {
  for (const slot of slots) {
    const date = new Date(slot.utc);
    const ctx = resolveScheduleContext(date, { timezone: TZ });
    const brief = inferScheduleBrief(date, { timezone: TZ });

    console.log("\n========================================");
    console.log(`LANE: ${slot.label}`);
    console.log(
      `  NY time: ${ctx.localWeekday} ${String(ctx.localHour).padStart(2, "0")}:${String(
        ctx.localMinute,
      ).padStart(2, "0")} ${TZ}`,
    );
    console.log(`  slotKey: ${ctx.slotKey}  ->  style: ${ctx.style}`);
    console.log(`  intent:  ${brief.intent}`);

    const candidates = getTrendingTopicsForDate(date, { timezone: TZ });
    console.log(`  candidate topics (${candidates.length}):`);
    for (const c of candidates) {
      console.log(`    • [${c.style}] ${c.topic}`);
    }
    const chosen = candidates[0];
    console.log(`  >> CHOSEN: [${chosen.style}] ${chosen.topic}`);

    const promptCtx = buildSchedulePromptContext(date, brief);
    const userPrompt = buildTweetPromptContext(chosen.topic, chosen.style, {
      promptContext: promptCtx,
    });

    console.log("  --- PROMPT SENT TO LLM (system = DEVIO persona) ---");
    console.log(userPrompt.split("\n").map((l) => "    " + l).join("\n"));

    let tweet = "";
    try {
      const result = await generateTweet(chosen.topic, chosen.style, {
        promptContext: promptCtx,
      });
      tweet = result?.text ?? "(null — safety filter blocked)";
    } catch (err) {
      tweet = `(generateTweet threw: ${(err as Error).message})`;
    }
    const isFallback = /DRY_RUN fallback/.test(tweet);
    console.log(
      `  --- RESULTING TWEET${isFallback ? " [DRY_RUN FALLBACK — no LLM key in container]" : ""} ---`,
    );
    console.log(`    ${tweet}`);
    console.log(`    [len ${[...tweet].length} chars]`);
  }
  console.log("\n========================================");
  console.log("DRY-RUN COMPLETE — nothing was posted.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
