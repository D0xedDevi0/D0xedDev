/**
 * Social Engine — Scheduler Tests
 *
 * Tests scheduling interval logic, rate-limit enforcement, and
 * graceful shutdown without requiring real LLM or platform API calls.
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-scheduler.ts
 */

import assert from "node:assert/strict";
import {
  parseScheduledSlot,
  shouldRunScheduledSlot,
} from "../scripts/scheduler.js";

// ─── Assertion helpers ────────────────────────────────────────────────────────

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

// ─── Inline scheduler logic mirrors ──────────────────────────────────────────

/**
 * Mirrors the interval resolution in scheduler.ts startScheduler().
 * Converts SOCIAL_POST_INTERVAL_MINUTES env var → milliseconds.
 */
function resolveIntervalMs(envMinutes?: string, overrideMs?: number): number {
  if (overrideMs !== undefined) return overrideMs;
  const minutes = Number(envMinutes ?? "60");
  return minutes * 60 * 1000;
}

// ─── Minimal rate limiter (mirrors common patterns) ───────────────────────────

interface RateLimiterConfig {
  /** Maximum posts allowed within the window. */
  maxPosts: number;
  /** Window duration in milliseconds. */
  windowMs: number;
}

interface RateLimiterState {
  postTimestamps: number[];
}

function createRateLimiter(config: RateLimiterConfig) {
  const state: RateLimiterState = { postTimestamps: [] };

  function canPost(nowMs: number): boolean {
    const windowStart = nowMs - config.windowMs;
    // Evict expired timestamps
    state.postTimestamps = state.postTimestamps.filter((t) => t >= windowStart);
    return state.postTimestamps.length < config.maxPosts;
  }

  function recordPost(nowMs: number): void {
    state.postTimestamps.push(nowMs);
  }

  function remainingCapacity(nowMs: number): number {
    const windowStart = nowMs - config.windowMs;
    const active = state.postTimestamps.filter((t) => t >= windowStart).length;
    return Math.max(0, config.maxPosts - active);
  }

  return { canPost, recordPost, remainingCapacity };
}

// ─── Fake scheduler that counts invocations ───────────────────────────────────

interface SchedulerHandle {
  tick: () => Promise<void>;
  stop: () => void;
  invocations: number;
}

function createFakeScheduler(
  _intervalMs: number,
  action: () => Promise<void>,
): SchedulerHandle {
  let invocations = 0;
  let stopped = false;

  return {
    async tick() {
      if (!stopped) {
        await action();
        invocations++;
      }
    },
    stop() {
      stopped = true;
    },
    get invocations() {
      return invocations;
    },
  };
}

// ─── Topic rotation mirror ─────────────────────────────────────────────────────

const TOPIC_ROTATION = [
  { topic: "Base L2 growing", style: "community" },
  { topic: "On-chain AI agents", style: "alpha" },
  { topic: "Building in public", style: "shitpost" },
];

function createTopicCursor(
  preferredStyle?: string,
  avoidTopics: string[] = [],
) {
  let index = 0;
  const normalizedAvoid = avoidTopics.map((topic) => topic.toLowerCase());
  const filtered = TOPIC_ROTATION.filter((entry) => {
    if (preferredStyle && entry.style !== preferredStyle) return false;
    return !normalizedAvoid.includes(entry.topic.toLowerCase());
  });
  const pool = filtered.length > 0 ? filtered : TOPIC_ROTATION;

  return {
    next() {
      const entry = pool[index % pool.length];
      index = (index + 1) % pool.length;
      return entry;
    },
    reset() {
      index = 0;
    },
  };
}

// ─── Test runner ──────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  console.log("\n🧪  Scheduler tests\n");

  await test("Scheduled slot parser maps the six approved daily lanes", () => {
    assert.deepEqual(parseScheduledSlot("gmbm:2026-07-14"), {
      slotId: "gmbm",
      slotKey: "gmbm",
      dayKey: "2026-07-14",
    });
    assert.deepEqual(parseScheduledSlot("alpha_1:2026-07-14"), {
      slotId: "alpha_1",
      slotKey: "global_alpha_watch",
      dayKey: "2026-07-14",
    });
    assert.deepEqual(parseScheduledSlot("alpha_2:2026-07-14"), {
      slotId: "alpha_2",
      slotKey: "global_alpha_watch",
      dayKey: "2026-07-14",
    });
    assert.deepEqual(parseScheduledSlot("project_1:2026-07-14"), {
      slotId: "project_1",
      slotKey: "prime_engagement",
      dayKey: "2026-07-14",
    });
    assert.deepEqual(parseScheduledSlot("project_2:2026-07-14"), {
      slotId: "project_2",
      slotKey: "prime_engagement",
      dayKey: "2026-07-14",
    });
    assert.deepEqual(parseScheduledSlot("late_alpha:2026-07-14"), {
      slotId: "late_alpha",
      slotKey: "degen_pulse",
      dayKey: "2026-07-14",
    });
    assert.equal(parseScheduledSlot("unknown:2026-07-14"), null);
  });

  await test("A scheduled slot runs once per UTC day and rejects repeats", () => {
    const slot = parseScheduledSlot("project_1:2026-07-14");
    assert.ok(slot);
    assert.equal(shouldRunScheduledSlot(slot, []), true);
    assert.equal(
      shouldRunScheduledSlot(slot, [
        {
          slotKey: "project_1",
          postedAt: "2026-07-14T15:30:00.000Z",
          dryRun: false,
        },
      ]),
      false,
    );
    assert.equal(
      shouldRunScheduledSlot(slot, [
        {
          slotKey: "project_1",
          postedAt: "2026-07-13T15:30:00.000Z",
          dryRun: false,
        },
      ]),
      true,
    );
  });

  await test("Dry-run receipts do not consume a live scheduled slot", () => {
    const slot = parseScheduledSlot("gmbm:2026-07-14");
    assert.ok(slot);
    assert.equal(
      shouldRunScheduledSlot(slot, [
        {
          slotKey: "gmbm",
          postedAt: "2026-07-14T12:00:00.000Z",
          dryRun: true,
        },
      ]),
      true,
    );
  });

  await test("Default interval is 60 minutes", () => {
    const ms = resolveIntervalMs(undefined, undefined);
    assert.equal(ms, 60 * 60 * 1000, "Default should be 3600000 ms (60 min)");
  });

  await test("Interval respects SOCIAL_POST_INTERVAL_MINUTES env var", () => {
    const ms = resolveIntervalMs("30", undefined);
    assert.equal(ms, 30 * 60 * 1000, "Should be 1800000 ms (30 min)");
  });

  await test("Override ms takes precedence over env var", () => {
    const ms = resolveIntervalMs("60", 5000);
    assert.equal(ms, 5000);
  });

  await test("Scheduler invokes action on each tick", async () => {
    let count = 0;
    const sched = createFakeScheduler(1000, async () => {
      count++;
    });
    await sched.tick();
    await sched.tick();
    await sched.tick();
    assert.equal(count, 3);
    assert.equal(sched.invocations, 3);
  });

  await test("Stopped scheduler does not invoke action after stop()", async () => {
    let count = 0;
    const sched = createFakeScheduler(1000, async () => {
      count++;
    });
    await sched.tick();
    sched.stop();
    await sched.tick(); // should be a no-op
    assert.equal(count, 1, "Only 1 invocation before stop");
  });

  await test("Rate limiter allows posts within window", () => {
    const rl = createRateLimiter({ maxPosts: 3, windowMs: 60_000 });
    const now = Date.now();
    assert.equal(rl.canPost(now), true);
    rl.recordPost(now);
    assert.equal(rl.canPost(now), true);
    rl.recordPost(now);
    assert.equal(rl.canPost(now), true);
  });

  await test("Rate limiter blocks posts when limit is reached", () => {
    const rl = createRateLimiter({ maxPosts: 2, windowMs: 60_000 });
    const now = Date.now();
    rl.recordPost(now);
    rl.recordPost(now);
    assert.equal(rl.canPost(now), false, "Should block after 2 posts");
  });

  await test("Rate limiter resets after window expires", () => {
    const rl = createRateLimiter({ maxPosts: 1, windowMs: 1_000 }); // 1s window
    const t0 = 1_000_000;
    rl.recordPost(t0);
    assert.equal(rl.canPost(t0 + 500), false, "Still within window");
    // Jump 2 seconds ahead — window expired
    assert.equal(rl.canPost(t0 + 2_000), true, "Window expired, should allow");
  });

  await test("Rate limiter reports remaining capacity correctly", () => {
    const rl = createRateLimiter({ maxPosts: 5, windowMs: 60_000 });
    const now = Date.now();
    assert.equal(rl.remainingCapacity(now), 5);
    rl.recordPost(now);
    rl.recordPost(now);
    assert.equal(rl.remainingCapacity(now), 3);
  });

  await test("Topic rotation cycles through all topics", () => {
    const cursor = createTopicCursor();
    const seen = new Set<string>();
    for (let i = 0; i < TOPIC_ROTATION.length; i++) {
      seen.add(cursor.next().topic);
    }
    assert.equal(
      seen.size,
      TOPIC_ROTATION.length,
      "All topics should appear once",
    );
  });

  await test("Topic cursor can prefer a target style", () => {
    const cursor = createTopicCursor("alpha");
    const first = cursor.next();
    assert.equal(first.style, "alpha");
  });

  await test("Topic cursor can avoid recently fatigued topics", () => {
    const cursor = createTopicCursor(undefined, ["Base L2 growing"]);
    assert.notEqual(cursor.next().topic, "Base L2 growing");
  });

  await test("Topic rotation wraps around to first topic", () => {
    const cursor = createTopicCursor();
    const first = cursor.next().topic;
    for (let i = 1; i < TOPIC_ROTATION.length; i++) cursor.next();
    const wrapped = cursor.next().topic;
    assert.equal(wrapped, first, "Should wrap back to first topic");
  });

  await test("Graceful shutdown: pending action completes before stop", async () => {
    let completed = false;
    const sched = createFakeScheduler(1000, async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      completed = true;
    });
    const tickPromise = sched.tick();
    await tickPromise;
    sched.stop();
    assert.equal(
      completed,
      true,
      "Action should complete even if stop() follows immediately",
    );
  });

  // ─── Cross-posting dry-run flag tests ──────────────────────────────────────

  await test("FARCASTER_DRY_RUN defaults to true (safe)", () => {
    const original = process.env.FARCASTER_DRY_RUN;
    delete process.env.FARCASTER_DRY_RUN;
    const isDryRun =
      process.env.FARCASTER_DRY_RUN !== undefined
        ? process.env.FARCASTER_DRY_RUN !== "false"
        : process.env.SOCIAL_DRY_RUN !== "false";
    if (original !== undefined) process.env.FARCASTER_DRY_RUN = original;
    assert.equal(isDryRun, true, "FARCASTER_DRY_RUN should default to true");
  });

  await test("MOLTBOOK_DRY_RUN defaults to true (safe)", () => {
    const original = process.env.MOLTBOOK_DRY_RUN;
    delete process.env.MOLTBOOK_DRY_RUN;
    const isDryRun =
      process.env.MOLTBOOK_DRY_RUN !== undefined
        ? process.env.MOLTBOOK_DRY_RUN !== "false"
        : process.env.SOCIAL_DRY_RUN !== "false";
    if (original !== undefined) process.env.MOLTBOOK_DRY_RUN = original;
    assert.equal(isDryRun, true, "MOLTBOOK_DRY_RUN should default to true");
  });

  await test("FARCASTER_DRY_RUN=false enables live posting", () => {
    process.env.FARCASTER_DRY_RUN = "false";
    const isDryRun =
      process.env.FARCASTER_DRY_RUN !== undefined
        ? process.env.FARCASTER_DRY_RUN !== "false"
        : process.env.SOCIAL_DRY_RUN !== "false";
    delete process.env.FARCASTER_DRY_RUN;
    assert.equal(
      isDryRun,
      false,
      "FARCASTER_DRY_RUN=false should disable dry-run",
    );
  });

  await test("MOLTBOOK_DRY_RUN=false enables live posting", () => {
    process.env.MOLTBOOK_DRY_RUN = "false";
    const isDryRun =
      process.env.MOLTBOOK_DRY_RUN !== undefined
        ? process.env.MOLTBOOK_DRY_RUN !== "false"
        : process.env.SOCIAL_DRY_RUN !== "false";
    delete process.env.MOLTBOOK_DRY_RUN;
    assert.equal(
      isDryRun,
      false,
      "MOLTBOOK_DRY_RUN=false should disable dry-run",
    );
  });

  await test("per-platform dry-run overrides global SOCIAL_DRY_RUN", () => {
    // Global SOCIAL_DRY_RUN=false but FARCASTER_DRY_RUN=true → Farcaster stays dry
    process.env.SOCIAL_DRY_RUN = "false";
    process.env.FARCASTER_DRY_RUN = "true";
    const farcasterDryRun =
      process.env.FARCASTER_DRY_RUN !== undefined
        ? process.env.FARCASTER_DRY_RUN !== "false"
        : process.env.SOCIAL_DRY_RUN !== "false";
    delete process.env.SOCIAL_DRY_RUN;
    delete process.env.FARCASTER_DRY_RUN;
    assert.equal(
      farcasterDryRun,
      true,
      "FARCASTER_DRY_RUN=true should override SOCIAL_DRY_RUN=false",
    );
  });

  // ─── Cross-posting per-platform failure isolation ───────────────────────────

  interface CrossPostResult {
    results: Array<{
      platform: string;
      success: boolean;
      postId?: string;
      error?: string;
    }>;
    successCount: number;
    failCount: number;
  }

  type PlatformPoster = (
    platform: string,
    content: string,
  ) => Promise<{
    platform: string;
    success: boolean;
    postId?: string;
    error?: string;
  }>;

  async function fakeCrossPost(
    platforms: string[],
    poster: PlatformPoster,
  ): Promise<CrossPostResult> {
    const results = await Promise.all(
      platforms.map((platform) =>
        poster(platform, "test content").then(
          (r) => r,
          (err: Error) => ({ platform, success: false, error: err.message }),
        ),
      ),
    );
    const successCount = results.filter((r) => r.success).length;
    const failCount = results.filter((r) => !r.success).length;
    return { results, successCount, failCount };
  }

  await test("cross-post: one platform failing does not block others", async () => {
    const poster: PlatformPoster = async (platform) => {
      if (platform === "farcaster") throw new Error("Farcaster API down");
      return { platform, success: true, postId: `id-${platform}` };
    };

    const result = await fakeCrossPost(
      ["twitter", "farcaster", "moltbook"],
      poster,
    );

    assert.equal(result.successCount, 2, "twitter + moltbook should succeed");
    assert.equal(result.failCount, 1, "farcaster should fail");
    const farcasterResult = result.results.find(
      (r) => r.platform === "farcaster",
    );
    assert.ok(farcasterResult, "farcaster result should be present");
    assert.equal(farcasterResult?.success, false);
    assert.ok(farcasterResult?.error?.includes("Farcaster API down"));
  });

  await test("cross-post: results include platform name and postId", async () => {
    const poster: PlatformPoster = async (platform) => ({
      platform,
      success: true,
      postId: `${platform}-post-123`,
    });

    const result = await fakeCrossPost(["twitter", "farcaster"], poster);

    assert.equal(result.successCount, 2);
    for (const r of result.results) {
      assert.ok(r.platform, "each result must include platform name");
      assert.ok(r.postId, `${r.platform} result must include postId`);
    }
  });

  await test("cross-post: all platforms failing returns zero successCount", async () => {
    const poster: PlatformPoster = async (platform) => {
      throw new Error(`${platform} unavailable`);
    };

    const result = await fakeCrossPost(
      ["twitter", "farcaster", "moltbook"],
      poster,
    );

    assert.equal(result.successCount, 0);
    assert.equal(result.failCount, 3);
  });

  await test("cross-post failure should not be treated as a successful scheduler post", async () => {
    const poster: PlatformPoster = async (platform) => {
      throw new Error(`${platform} unavailable`);
    };
    const result = await fakeCrossPost(["twitter", "farcaster"], poster);
    const primary = result.results.find((r) => r.success) ?? result.results[0];
    const shouldLogSuccess =
      !!primary && primary.success && result.successCount > 0;
    assert.equal(shouldLogSuccess, false);
  });

  await test("cross-post: empty platform list returns zero results", async () => {
    const poster: PlatformPoster = async (platform) => ({
      platform,
      success: true,
      postId: "id",
    });
    const result = await fakeCrossPost([], poster);
    assert.equal(result.successCount, 0);
    assert.equal(result.failCount, 0);
    assert.equal(result.results.length, 0);
  });

  // ─── Summary ────────────────────────────────────────────────────────────────

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Test runner failed:", err);
  process.exit(1);
});
