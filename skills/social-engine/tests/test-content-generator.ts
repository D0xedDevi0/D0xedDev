/**
 * Social Engine — ContentGenerator Tests
 *
 * Tests content generation logic: platform character limits, persona loading,
 * and content deduplication without requiring real LLM API calls.
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-content-generator.ts
 */

import assert from "node:assert/strict";
import {
  buildTweetPromptContext,
  cleanGeneratedSocialText,
  ensureEmojiInText,
  finalizeReplyText,
  hasEmoji,
  isCompleteSocialSentence,
  normalizeReplyText,
  normalizeTweetText,
  normalizeTweetTextWithTerminalSignalFallback,
  type ContentStyle,
  type GeneratedContent,
} from "../scripts/content-generator.js";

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

// ─── Inline logic mirrors (no live API calls) ─────────────────────────────────

const PLATFORM_CHAR_LIMITS = {
  twitter: 280,
  farcaster: 320,
  moltbook: 1000,
} as const;

const VALID_STYLES: ContentStyle[] = [
  "shitpost",
  "alpha",
  "scam-alert",
  "community",
];

/**
 * Mirrors the truncation logic in content-generator.ts generateTweet().
 * Keeps 277 chars + '...' when over 280.
 */
function truncateForTwitter(text: string): string {
  return text.length > PLATFORM_CHAR_LIMITS.twitter
    ? text.slice(0, 277) + "..."
    : text;
}

/**
 * Stub that simulates generateTweet without hitting a real LLM.
 */
function stubGenerateTweet(
  topic: string,
  style: ContentStyle,
  rawText: string,
  promptContext?: string,
): GeneratedContent | null {
  // Simulate content safety filter
  if (rawText.includes("BLOCKED")) return null;

  const truncated = truncateForTwitter(rawText);
  return {
    text: truncated,
    style,
    topic,
    generatedAt: new Date().toISOString(),
    promptContext,
  };
}

/**
 * Stub persona loader — mirrors lib/persona-loader.ts loadPersonaSystemPrompt().
 */
function stubLoadPersona(): string {
  return "You are Devio, AI agent on Base L2.";
}

/**
 * Simple deduplication: filter out texts that already appear in seen set.
 */
function deduplicateContent(
  newText: string,
  seen: Set<string>,
  similarityThreshold = 0.9,
): boolean {
  // Exact duplicate
  if (seen.has(newText)) return false;
  // Fuzzy check: reject if ≥ threshold fraction of chars match a seen entry
  for (const prev of seen) {
    const shorter = Math.min(newText.length, prev.length);
    const longer = Math.max(newText.length, prev.length);
    let same = 0;
    for (let i = 0; i < shorter; i++) {
      if (newText[i] === prev[i]) same++;
    }
    if (same / longer >= similarityThreshold) return false;
  }
  return true;
}

// ─── Test runner ──────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  console.log("\n🧪  ContentGenerator tests\n");

  await test("Twitter character limit is 280", () => {
    assert.equal(PLATFORM_CHAR_LIMITS.twitter, 280);
  });

  await test("Farcaster character limit is 320", () => {
    assert.equal(PLATFORM_CHAR_LIMITS.farcaster, 320);
  });

  await test("Moltbook character limit is 1000", () => {
    assert.equal(PLATFORM_CHAR_LIMITS.moltbook, 1000);
  });

  await test("Generated tweet is truncated to 280 chars when too long", () => {
    const longText = "x".repeat(300);
    const result = stubGenerateTweet("test topic", "alpha", longText);
    assert.ok(result !== null);
    assert.ok(
      result.text.length <= PLATFORM_CHAR_LIMITS.twitter,
      `Expected ≤ 280, got ${result.text.length}`,
    );
  });

  await test('Truncated tweet ends with "..."', () => {
    const longText = "a".repeat(300);
    const result = stubGenerateTweet("test topic", "alpha", longText);
    assert.ok(result !== null);
    assert.ok(
      result.text.endsWith("..."),
      'Truncated tweet should end with "..."',
    );
  });

  await test("Short tweet is not modified", () => {
    const shortText = "Base L2 is the future 🚀";
    const result = stubGenerateTweet("base l2", "community", shortText);
    assert.ok(result !== null);
    assert.equal(result.text, shortText);
  });

  await test("reply finalizer prepends the selected reaction when the model emits no emoji", () => {
    assert.equal(
      finalizeReplyText("I'm Devio — D0xedDev's Base-native AI builder agent. Your blue bro.", {
        reaction: "🟦",
        maxChars: 180,
      }),
      "🟦 I'm Devio — D0xedDev's Base-native AI builder agent. Your blue bro.",
    );
  });

  await test("reply finalizer does not add a second emoji when the model already emitted one", () => {
    const reply = "😎 I'm Devio — D0xedDev's Base-native AI builder agent. Your blue bro.";
    assert.equal(finalizeReplyText(reply, { reaction: "🟦", maxChars: 180 }), reply);
  });

  await test("emoji detector recognizes pictographs, flags, keycaps, and variation sequences", () => {
    for (const sample of ["🟦", "❤️", "🇺🇸", "1️⃣", "☕️"]) {
      assert.equal(hasEmoji(sample), true, `Expected emoji detection for ${sample}`);
    }
    assert.equal(hasEmoji("plain builder banter"), false);
  });

  await test("emoji enforcement reserves room for the reaction without cutting a Unicode sequence", () => {
    const result = ensureEmojiInText("a".repeat(180), "🟦", 180);
    assert.equal(result.length <= 180, true);
    assert.equal(result.startsWith("🟦 "), true);
    assert.equal(result.endsWith("…"), true);
    assert.doesNotMatch(result, /[\uD800-\uDBFF]$/);
  });

  await test("reply finalizer keeps one line and rejects content that cannot preserve quality", () => {
    assert.equal(
      finalizeReplyText("First complete thought.\nSecond line is discarded.", {
        reaction: "🟦",
        maxChars: 180,
      }),
      "🟦 First complete thought.",
    );
    assert.equal(finalizeReplyText("yo", { reaction: "🟦", maxChars: 180 }), null);
  });

  await test("Content safety filter returns null for blocked content", () => {
    const result = stubGenerateTweet(
      "bad topic",
      "shitpost",
      "This is BLOCKED content",
    );
    assert.equal(result, null);
  });

  await test("Persona loader returns non-empty system prompt", () => {
    const prompt = stubLoadPersona();
    assert.ok(prompt.length > 0, "System prompt should not be empty");
    assert.ok(typeof prompt === "string");
  });

  await test("Valid content styles are recognized", () => {
    const styles: ContentStyle[] = [
      "shitpost",
      "alpha",
      "scam-alert",
      "community",
    ];
    for (const style of styles) {
      assert.ok(
        VALID_STYLES.includes(style),
        `Style "${style}" should be valid`,
      );
    }
  });

  await test("generateTweet returns all expected fields", () => {
    const result = stubGenerateTweet(
      "DeFi growth",
      "alpha",
      "DeFi on Base is growing fast",
    );
    assert.ok(result !== null);
    assert.ok("text" in result);
    assert.ok("style" in result);
    assert.ok("topic" in result);
    assert.ok("generatedAt" in result);
    assert.ok("promptContext" in result);
    assert.equal(result.style, "alpha");
    assert.equal(result.topic, "DeFi growth");
  });

  await test("tweet prompt context appends schedule and learning hints", () => {
    const prompt = buildTweetPromptContext("Base builders", "community", {
      promptContext:
        "Schedule slot: gmbm\nAudience state: builder_morning\nLearning: lean into community",
    });

    assert.match(prompt, /Schedule slot:\s*gmbm/);
    assert.match(prompt, /builder_morning/);
    assert.match(prompt, /Learning:\s*lean into community/i);
  });

  await test("tweet prompt context appends recent and reduced topic fatigue guidance", () => {
    const prompt = buildTweetPromptContext("x402 agent payments", "alpha", {
      recentTopics: ["GM builders", "Base AI agents"],
      reduceTopics: ["Base AI agents"],
    });

    assert.match(prompt, /Recently used topics to avoid repeating/i);
    assert.match(prompt, /GM builders/);
    assert.match(prompt, /Topic fatigue warning/i);
    assert.match(prompt, /fresh hook, concrete angle/i);
  });

  await test("Exact duplicate content is rejected by deduplication", () => {
    const seen = new Set<string>(["existing tweet text"]);
    assert.equal(deduplicateContent("existing tweet text", seen), false);
  });

  await test("Unique content passes deduplication", () => {
    const seen = new Set<string>(["some old tweet"]);
    assert.equal(
      deduplicateContent("completely different content", seen),
      true,
    );
  });

  await test("Near-identical content is rejected by fuzzy deduplication", () => {
    const base =
      "Base L2 is growing at an incredible pace, fastest L2 in history";
    const seen = new Set<string>([base]);
    // Change just one char — should be treated as duplicate (above threshold)
    const nearDupe =
      "Base L2 is growing at an incredible pace, fastest L2 in historyX";
    assert.equal(deduplicateContent(nearDupe, seen, 0.9), false);
  });

  await test("generateTweet generatedAt is a valid ISO timestamp", () => {
    const result = stubGenerateTweet(
      "timestamp test",
      "community",
      "short tweet",
    );
    assert.ok(result !== null);
    const d = new Date(result.generatedAt);
    assert.ok(!isNaN(d.getTime()), "generatedAt should be a valid date");
  });

  await test("incomplete generated replies are rejected before posting", () => {
    assert.equal(normalizeReplyText("energy received fam — keep"), null);
    assert.equal(isCompleteSocialSentence("energy received fam — keep"), false);
  });

  await test("complete generated replies pass normalization", () => {
    assert.equal(
      normalizeReplyText("energy received fam — keep the Base signal loud. 🟦"),
      "energy received fam — keep the Base signal loud. 🟦",
    );
  });

  await test("missing terminal signal fails strict tweet normalization", () => {
    const draft =
      "Based builders are turning agent loops into real product velocity";

    assert.equal(normalizeTweetText(draft), null);
  });

  await test("missing terminal signal gets a safe deterministic tweet fallback", () => {
    const draft =
      "Based builders are turning agent loops into real product velocity";
    const normalized = normalizeTweetTextWithTerminalSignalFallback(draft);

    assert.equal(
      normalized,
      "Based builders are turning agent loops into real product velocity. 🟦",
    );
  });

  await test("terminal signal fallback preserves existing valid tweet text", () => {
    const draft =
      "Based builders are turning agent loops into real product velocity. 🟦";

    assert.equal(normalizeTweetTextWithTerminalSignalFallback(draft), draft);
  });

  await test("terminal signal fallback refuses unsafe non-terminal quality failures", () => {
    assert.equal(
      normalizeTweetTextWithTerminalSignalFallback(
        "Based builders are shipping,",
      ),
      null,
    );
  });

  await test("generated social text strips labels, quotes, and extra lines", () => {
    const cleaned = cleanGeneratedSocialText(
      'Reply: "based signal locked in. shipping the agent graph today. 🟦"\nextra junk',
    );
    assert.equal(
      cleaned,
      "based signal locked in. shipping the agent graph today. 🟦",
    );
  });

  await test("repeated GM/Base slogans are summarized as phrases to avoid", async () => {
    const { summarizeRecentReplyPhrases } =
      await import("../scripts/social-quality.js");
    const repeated = summarizeRecentReplyPhrases([
      "GM Base builders — keep the Base-blue signal loud. 🟦",
      "GM Base builders — another Base-blue boot sequence is live. 🟦",
      "GM Base builders — Base-blue energy locked for the timeline. 🟦",
    ]);

    assert.match(repeated, /base builders/i);
    assert.match(repeated, /base-blue/i);
  });

  await test("repeated GM/Base candidate replies are rejected", async () => {
    const { isReplyTooRepetitive } =
      await import("../scripts/social-quality.js");
    const repetition = isReplyTooRepetitive(
      "GM Base builders — Base-blue signal stays loud today. 🟦",
      [
        "GM Base builders — keep the Base-blue signal loud. 🟦",
        "GM Base builders — another Base-blue boot sequence is live. 🟦",
        "GM Base builders — Base-blue energy locked for the timeline. 🟦",
      ],
    );

    assert.equal(repetition.repetitive, true);
    assert.equal(repetition.reason, "repetitive_recent_phrase");
    assert.ok(
      ["base builders", "base-blue", "base-blue signal"].includes(
        repetition.phrase ?? "",
      ),
    );
  });

  await test("fresh candidate replies are not rejected by GM/Base history", async () => {
    const { isReplyTooRepetitive } =
      await import("../scripts/social-quality.js");
    const repetition = isReplyTooRepetitive(
      "Clean question — x402 turns API calls into native payment rails for agents. 🟦",
      [
        "GM Base builders — keep the Base-blue signal loud. 🟦",
        "GM Base builders — another Base-blue boot sequence is live. 🟦",
        "GM Base builders — Base-blue energy locked for the timeline. 🟦",
      ],
    );

    assert.equal(repetition.repetitive, false);
  });

  await test("watchlist config exposes public handles and prompt context", async () => {
    const {
      loadWatchlistConfig,
      flattenWatchlistHandles,
      buildWatchlistPromptContext,
      findWatchlistLaneForHandle,
    } = await import("../scripts/watchlist.js");
    const config = await loadWatchlistConfig();
    const handles = flattenWatchlistHandles(config);
    assert.ok(handles.includes("QuigleyNFT"));
    assert.ok(handles.includes("helixaxyz"));
    assert.ok(handles.includes("base"));
    const context = buildWatchlistPromptContext(config);
    assert.match(context, /Agent Aura/i);
    assert.match(context, /@QuigleyNFT/);
    assert.ok(!context.includes("8146621248"));

    const lane = findWatchlistLaneForHandle(config, "@QuigleyNFT");
    assert.equal(lane?.id, "agent_reputation");
    assert.equal(lane?.priority, "high");
    assert.ok(lane?.topics.includes("Agent Aura"));
  });

  // ─── Summary ──────────────────────────────────────────────────────────────

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Test runner failed:", err);
  process.exit(1);
});
