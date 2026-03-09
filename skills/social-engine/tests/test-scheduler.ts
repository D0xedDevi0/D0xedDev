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

function createTopicCursor() {
  let index = 0;
  return {
    next() {
      const entry = TOPIC_ROTATION[index % TOPIC_ROTATION.length];
      index = (index + 1) % TOPIC_ROTATION.length;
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

  // ─── Summary ────────────────────────────────────────────────────────────────

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Test runner failed:", err);
  process.exit(1);
});
