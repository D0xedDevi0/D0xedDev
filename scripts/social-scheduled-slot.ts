#!/usr/bin/env node

import { runWithSocialWriterLock } from "../skills/social-engine/scripts/social-writer-lock.js";
import { loadRuntimeEnv } from "../skills/social-engine/scripts/env-loader.js";
import {
  parseScheduledSlot,
  runScheduledPost,
} from "../skills/social-engine/scripts/scheduler.js";

async function main(): Promise<void> {
  loadRuntimeEnv();

  const rawSlot = process.argv[2] ?? process.env.SOCIAL_SCHEDULED_SLOT ?? "";
  const dayKey = new Date().toISOString().slice(0, 10);
  const normalizedSlot = rawSlot.includes(":") ? rawSlot : `${rawSlot}:${dayKey}`;
  const slot = parseScheduledSlot(normalizedSlot);
  if (!slot) {
    throw new Error(
      "Expected slot argument <gmbm|global_alpha_watch|prime_engagement|degen_pulse>:YYYY-MM-DD",
    );
  }

  process.env.SOCIAL_SCHEDULED_SLOT = `${slot.slotKey}:${slot.dayKey}`;
  process.env.SOCIAL_DRY_RUN = "false";
  process.env.SOCIAL_AUTONOMOUS_ROUTINE_POSTING = "true";
  process.env.SOCIAL_PLATFORMS_ENABLED = "twitter";
  process.env.VISUAL_ENGINE_ENABLED = "false";

  await runWithSocialWriterLock(() => runScheduledPost());
}

main().catch((error) => {
  console.error("[social-scheduled-slot]", (error as Error).message);
  process.exitCode = 1;
});
