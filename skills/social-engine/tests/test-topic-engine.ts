/**
 * Social Engine — Topic Engine Tests
 *
 * Verifies topic fatigue scoring without touching live platform APIs.
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-topic-engine.ts
 */

import assert from "node:assert/strict";
import type { ContentStyle } from "../scripts/content-generator.js";
import {
  pickTopic,
  scoreTopicCandidate,
  getTrendingTopicsForDate,
  type TopicEntry,
  type TopicSelectionOptions,
} from "../scripts/topic-engine.js";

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

function topic(
  name: string,
  style: ContentStyle = "alpha",
  source = "test",
): TopicEntry {
  return { topic: name, style, source };
}

async function main(): Promise<void> {
  console.log("\n🧪  Topic engine tests\n");

  await test("avoidTopics hard-excludes exact fatigued topics when alternatives exist", () => {
    const pool = [
      topic("Base AI agents"),
      topic("x402 payment rails"),
      topic("On-chain reputation"),
    ];

    const selected = pickTopic(pool, {
      avoidTopics: ["Base AI agents"],
      random: () => 0,
    });

    assert.notEqual(selected.topic, "Base AI agents");
    assert.equal(selected.topic, "x402 payment rails");
  });

  await test("reduceTopics are deprioritized behind fresh candidates", () => {
    const reduced = topic("GM builders", "community");
    const fresh = topic("x402 merchant checkout", "community");

    assert.ok(
      scoreTopicCandidate(fresh, { reduceTopics: ["GM builders"] }) >
        scoreTopicCandidate(reduced, { reduceTopics: ["GM builders"] }),
    );

    const selected = pickTopic([reduced, fresh], {
      reduceTopics: ["GM builders"],
      random: () => 0,
    });

    assert.equal(selected.topic, "x402 merchant checkout");
  });

  await test("combined recent and reduce fatigue does not masquerade as avoid", () => {
    const reduced = topic("GM builders", "community");
    const selected = pickTopic([reduced], {
      recentTopics: ["GM builders"],
      reduceTopics: ["GM builders"],
      random: () => 0,
    });

    assert.equal(selected.topic, "GM builders");
    assert.equal(selected.fatigueReason, "reduce");
    assert.equal(selected.fatigueScore, 5);
  });

  await test("overlapping avoid/reduce/recent fatigue score is clamped for prompt safety", () => {
    const reduced = topic("GM builders", "community");
    const selected = pickTopic([reduced], {
      avoidTopics: ["GM builders"],
      recentTopics: ["GM builders"],
      reduceTopics: ["GM builders"],
      random: () => 0,
    });

    assert.equal(selected.topic, "GM builders");
    assert.equal(selected.fatigueReason, "avoid");
    assert.equal(selected.fatigueScore, 0);
  });

  await test("recentTopics penalize repeated scheduled subjects even without avoid fatigue", () => {
    const repeated = topic("Base L2 growing faster than any other L2");
    const fresh = topic("x402 payment middleware for agents");

    assert.ok(
      scoreTopicCandidate(fresh, {
        recentTopics: ["Base L2 growing faster than any other L2"],
      }) >
        scoreTopicCandidate(repeated, {
          recentTopics: ["Base L2 growing faster than any other L2"],
        }),
    );

    const selected = pickTopic([repeated, fresh], {
      recentTopics: ["Base L2 growing faster than any other L2"],
      random: () => 0,
    });

    assert.equal(selected.topic, "x402 payment middleware for agents");
  });

  await test("preferred style is honored before fatigue scoring", () => {
    const pool = [
      topic("Fresh alpha topic", "alpha"),
      topic("Fresh community topic", "community"),
      topic("Reduced community topic", "community"),
    ];

    const selected = pickTopic(pool, {
      preferredStyle: "community",
      reduceTopics: ["Reduced community topic"],
      random: () => 0,
    });

    assert.equal(selected.style, "community");
    assert.equal(selected.topic, "Fresh community topic");
  });

  await test("falls back to avoided topics only when every preferred candidate is avoided", () => {
    const pool = [topic("Only alpha", "alpha"), topic("Community option", "community")];

    const selected = pickTopic(pool, {
      preferredStyle: "alpha",
      avoidTopics: ["Only alpha"],
      random: () => 0,
    });

    assert.equal(selected.topic, "Only alpha");
    assert.equal(selected.style, "alpha");
    assert.equal(selected.fatigueReason, "avoid");
  });

  await test("global early-morning topics bias toward Based Chads alpha scanning", () => {
    const topics = getTrendingTopicsForDate(new Date("2026-06-11T07:30:00Z"), {
      timezone: "America/New_York",
    });

    assert.ok(topics.length >= 3);
    assert.ok(topics.every((entry) => entry.source === "global-alpha-watch"));
    assert.ok(topics.some((entry) => /Based Chads|Base ecosystem|Coinbase/i.test(entry.topic)));
    assert.ok(topics.some((entry) => entry.style === "alpha"));
  });

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Test runner failed:", err);
  process.exit(1);
});
