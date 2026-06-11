/**
 * Social Engine — Social Strategy Tests
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-social-strategy.ts
 */

import assert from "node:assert/strict";
import {
  buildSchedulePromptContext,
  inferScheduleBrief,
  resolveScheduleContext,
} from "../scripts/social-strategy.js";

let passed = 0;
let failed = 0;

async function test(
  name: string,
  fn: () => void | Promise<void>,
): Promise<void> {
  try {
    await fn();
    console.log(`  ✅  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌  ${name}`);
    console.error(`       ${(err as Error).message}`);
    failed++;
  }
}

async function main(): Promise<void> {
  console.log("\n🧪  Social Strategy tests\n");

  await test("GmBM resolves to community style and builder-morning audience state", () => {
    const context = resolveScheduleContext(new Date("2026-05-11T11:00:00Z"), {
      timezone: "America/New_York",
      slotKey: "gmbm",
    });
    const brief = inferScheduleBrief(context);

    assert.equal(context.slotKey, "gmbm");
    assert.equal(context.localHour, 7);
    assert.equal(brief.style, "community");
    assert.equal(brief.audienceState, "builder_morning");
  });

  await test("Thursday midday resolves to flagship authority mode", () => {
    const context = resolveScheduleContext(new Date("2026-05-14T16:24:00Z"), {
      timezone: "America/New_York",
      slotKey: "flagship_thread",
    });
    const brief = inferScheduleBrief(context);

    assert.equal(context.localWeekday, "Thursday");
    assert.equal(context.localHour, 12);
    assert.equal(brief.intent, "flagship_narrative");
    assert.equal(brief.authorityMode, true);
    assert.match(brief.tone, /authority/i);
  });

  await test("Schedule context respects America/New_York timezone", () => {
    const context = resolveScheduleContext(new Date("2026-05-11T11:00:00Z"), {
      timezone: "America/New_York",
    });
    const westCoast = resolveScheduleContext(new Date("2026-05-11T11:00:00Z"), {
      timezone: "America/Los_Angeles",
    });

    assert.equal(context.localHour, 7);
    assert.equal(westCoast.localHour, 4);
    assert.equal(context.timezone, "America/New_York");
  });

  await test("Late-night early-morning window resolves to global alpha watch", () => {
    const context = resolveScheduleContext(new Date("2026-06-11T07:30:00Z"), {
      timezone: "America/New_York",
    });
    const brief = inferScheduleBrief(context);
    const prompt = buildSchedulePromptContext(context, brief);

    assert.equal(context.localHour, 3);
    assert.equal(context.slotKey, "global_alpha_watch");
    assert.equal(brief.style, "alpha");
    assert.match(brief.audienceState, /global|overseas/i);
    assert.match(prompt, /Based Chads|repost|overseas/i);

    // Validate 6am ET (within 5–7am portion of the 2am–8am window) to guard against
    // gmbm accidentally overriding global_alpha_watch in that range.
    const context6am = resolveScheduleContext(new Date("2026-06-11T10:30:00Z"), {
      timezone: "America/New_York",
    });
    assert.equal(context6am.localHour, 6);
    assert.equal(context6am.slotKey, "global_alpha_watch");
  });

  await test("Degen pulse still owns the 10pm-2am night slot", () => {
    const context = resolveScheduleContext(new Date("2026-06-11T03:30:00Z"), {
      timezone: "America/New_York",
    });

    assert.equal(context.localHour, 23);
    assert.equal(context.slotKey, "degen_pulse");
  });

  await test("Prompt context includes humanized schedule guidance", () => {
    const context = resolveScheduleContext(new Date("2026-05-11T11:00:00Z"), {
      timezone: "America/New_York",
      slotKey: "gmbm",
    });
    const brief = inferScheduleBrief(context);
    const prompt = buildSchedulePromptContext(context, brief);

    assert.match(prompt, /builder_morning/);
    assert.match(prompt, /Good morning, Based morning/i);
    assert.match(prompt, /life-like|human/i);
  });

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
