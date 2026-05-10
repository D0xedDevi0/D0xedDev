# Social Engine A+C then B Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** Upgrade the social engine so scheduled posts use real schedule-aware generation with a feedback/learning loop, then strengthen the mention/reply engine to feel more human while staying safe.

**Architecture:** Add two new pure modules — one for schedule/psychology-aware posting strategy and one for learning/performance memory — then thread them through `scheduler.ts`, `topic-engine.ts`, `content-generator.ts`, and `twitter-client.ts`. After that, add a reply strategy layer that classifies mention intent, blocks risky mentions, builds richer reply context, and persists mention state for safer lifelike automation.

**Tech Stack:** TypeScript, tsx test scripts, existing social engine modules, existing ML bridge health check, existing A/B framework, existing Twitter/X client.

---

### Task 1: Add schedule-aware social strategy module

**Objective:** Create a pure scheduling/brief module that maps local time + optional slot key to audience state, mood, style, and prompt addenda.

**Files:**
- Create: `skills/social-engine/scripts/social-strategy.ts`
- Test: `skills/social-engine/tests/test-social-strategy.ts`

**Step 1: Write failing test**
- Assert `gmbm` resolves to community style and builder-morning audience state.
- Assert Thursday midday resolves to flagship/authority leaning behavior.
- Assert schedule context respects `America/New_York` timezone.

**Step 2: Run test to verify failure**
Run: `npx tsx skills/social-engine/tests/test-social-strategy.ts`
Expected: FAIL because module does not exist yet.

**Step 3: Write minimal implementation**
- Export `resolveScheduleContext()`
- Export `inferScheduleBrief()`
- Export `buildSchedulePromptContext()`
- Include slot keys for `gmbm`, `flagship_thread`, `prime_engagement`, `degen_pulse`, `weekly_reset`

**Step 4: Run test to verify pass**
Run: `npx tsx skills/social-engine/tests/test-social-strategy.ts`
Expected: PASS

---

### Task 2: Add performance + learning loop module

**Objective:** Create a learning module that scores performance memory, summarizes recent winning styles/topics, checks ML availability, and produces prompt context.

**Files:**
- Create: `skills/social-engine/scripts/social-learning.ts`
- Test: `skills/social-engine/tests/test-social-learning.ts`

**Step 1: Write failing test**
- Assert performance score weights replies/shares above likes.
- Assert recent repeated topics are flagged as avoid/reduce.
- Assert style summaries produce top style ordering.

**Step 2: Run test to verify failure**
Run: `npx tsx skills/social-engine/tests/test-social-learning.ts`
Expected: FAIL because module does not exist yet.

**Step 3: Write minimal implementation**
- Export pure scoring helpers.
- Export `buildLearningInsights()`.
- Export `refreshPerformanceMemory()` with graceful fallback when live metrics are unavailable.
- Persist to `skills/social-engine/data/performance-memory.json`.

**Step 4: Run test to verify pass**
Run: `npx tsx skills/social-engine/tests/test-social-learning.ts`
Expected: PASS

---

### Task 3: Thread schedule + learning into generation and scheduler

**Objective:** Make scheduled posts use schedule/learning context instead of generic rotation only.

**Files:**
- Modify: `skills/social-engine/scripts/content-generator.ts`
- Modify: `skills/social-engine/scripts/topic-engine.ts`
- Modify: `skills/social-engine/scripts/scheduler.ts`
- Modify: `skills/social-engine/scripts/twitter-client.ts`
- Optionally modify: `skills/social-engine/tests/test-scheduler.ts`

**Step 1: Write failing/updated tests**
- Extend or add assertions that schedule-aware context is included in prompt building.
- Assert topic selection can prefer a style and exclude recently overused topics.
- Assert learning refresh does not crash in dry-run.

**Step 2: Run tests to verify failure**
Run:
- `npx tsx skills/social-engine/tests/test-social-strategy.ts`
- `npx tsx skills/social-engine/tests/test-social-learning.ts`
- `npx tsx skills/social-engine/tests/test-scheduler.ts`
Expected: at least one FAIL while integration hooks are missing.

**Step 3: Write minimal implementation**
- Allow `generateTweet()` to accept prompt context metadata.
- Allow `getNextTopic()` to accept style/recent-topic hints.
- In `scheduler.ts`, build schedule context, refresh learning insights, pick topic with hints, then log slot/learning metadata with posted tweets.
- In `twitter-client.ts`, add a safe metrics fetcher and env fallbacks for user id/username.

**Step 4: Run tests to verify pass**
Run the same 3 test commands.
Expected: PASS

---

### Task 4: Add reply strategy module

**Objective:** Create a pure mention/reply strategy layer for intent classification, escalation, and humanized reply context.

**Files:**
- Create: `skills/social-engine/scripts/reply-strategy.ts`
- Test: `skills/social-engine/tests/test-reply-strategy.ts`

**Step 1: Write failing test**
- Assert scam/legal/wallet transfer language escalates.
- Assert praise, collab, alpha request, and general question classify correctly.
- Assert reply context includes intent, tone, and safety guidance.

**Step 2: Run test to verify failure**
Run: `npx tsx skills/social-engine/tests/test-reply-strategy.ts`
Expected: FAIL because module does not exist yet.

**Step 3: Write minimal implementation**
- Export `classifyMentionIntent()`
- Export `shouldEscalateMention()`
- Export `buildReplyGenerationContext()`
- Export helper to decide whether a mention should be auto-replied to.

**Step 4: Run test to verify pass**
Run: `npx tsx skills/social-engine/tests/test-reply-strategy.ts`
Expected: PASS

---

### Task 5: Integrate reply strategy into mention monitor

**Objective:** Make mention monitoring safer, more human, and persistent across restarts.

**Files:**
- Modify: `skills/social-engine/scripts/mention-monitor.ts`
- Optionally modify: `skills/social-engine/scripts/content-generator.ts`

**Step 1: Write failing/updated test**
- Add assertions that risky mentions are skipped/escalated and reply context is enriched.

**Step 2: Run tests to verify failure**
Run:
- `npx tsx skills/social-engine/tests/test-reply-strategy.ts`
- `npx tsx skills/social-engine/tests/test-content-generator.ts`
Expected: FAIL while integration hooks are missing.

**Step 3: Write minimal implementation**
- Persist mention state in a small JSON file.
- Skip duplicate replies and risky mentions.
- Build schedule/learning/reply-intent context before calling `generateReply()`.
- Log reply metadata to engagement log.

**Step 4: Run tests to verify pass**
Run the same test commands.
Expected: PASS

---

### Task 6: Update docs/skill and verify end-to-end

**Objective:** Document the new capabilities and verify the local social engine paths compile and tests pass.

**Files:**
- Modify: `skills/social-engine/SKILL.md`

**Step 1: Run verification**
Run:
- `npx tsx skills/social-engine/tests/test-social-strategy.ts`
- `npx tsx skills/social-engine/tests/test-social-learning.ts`
- `npx tsx skills/social-engine/tests/test-reply-strategy.ts`
- `npx tsx skills/social-engine/tests/test-content-generator.ts`
- `npx tsx skills/social-engine/tests/test-platform-router.ts`
- `npx tsx skills/social-engine/tests/test-scheduler.ts`

**Step 2: Review skill docs**
- Add notes for schedule-aware posting, learning loop, performance memory, and safer mention strategy.

**Step 3: Final verification**
- `git diff --stat`
- `git diff -- skills/social-engine lib/persona-loader.ts`

**Done when:**
- New tests pass.
- Scheduler code uses schedule + learning context.
- Mention monitor uses intent + escalation logic.
- Skill docs reflect the new behavior.
