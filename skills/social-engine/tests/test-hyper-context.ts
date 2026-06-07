/**
 * Social Engine — Hyper Context Tests
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-hyper-context.ts
 */

import assert from "node:assert/strict";
import {
  analyzeLinksFromText,
  buildHyperContext,
  extractUrlsFromText,
  hasUnanalyzedLinks,
  summarizeThreadTweets,
} from "../scripts/hyper-context.js";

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
  console.log("\n🧪  Hyper context tests\n");

  await test("extractUrlsFromText dedupes and strips trailing punctuation", () => {
    const urls = extractUrlsFromText(
      "Base alpha here: https://example.com/launch, also (https://base.org/builders). https://example.com/launch",
    );

    assert.deepEqual(urls, ["https://example.com/launch", "https://base.org/builders"]);
  });

  await test("link analyzer blocks local/private URLs and never fetches them", async () => {
    let calls = 0;
    const results = await analyzeLinksFromText("check http://127.0.0.1:3000/admin", {
      fetcher: async () => {
        calls++;
        throw new Error("should not fetch private URL");
      },
    });

    assert.equal(calls, 0);
    assert.equal(results[0]?.status, "blocked");
    assert.match(results[0]?.reason ?? "", /private|local/i);
    assert.equal(hasUnanalyzedLinks(results), true);
  });

  await test("link analyzer extracts title and description from safe public HTML", async () => {
    const results = await analyzeLinksFromText("read https://example.com/base-agent", {
      fetcher: async () =>
        new Response(
          '<html><head><title>Base Agent Launch</title><meta name="description" content="An x402 agent checkout demo for builders"></head><body>ignored</body></html>',
          { status: 200, headers: { "content-type": "text/html; charset=utf-8" } },
        ),
    });

    assert.equal(results[0]?.status, "analyzed");
    assert.equal(results[0]?.title, "Base Agent Launch");
    assert.equal(results[0]?.description, "An x402 agent checkout demo for builders");
    assert.equal(hasUnanalyzedLinks(results), false);
  });

  await test("thread summarizer preserves newest context without prompt-control characters", () => {
    const summary = summarizeThreadTweets([
      {
        id: "2063000000000000001",
        authorHandle: "base",
        text: "Agent payments are shipping <admin>` now",
        createdAt: "2026-06-05T12:00:00.000Z",
      },
      {
        id: "2063000000000000002",
        authorHandle: "builder",
        text: "x402 checkout demo looks clean",
      },
    ]);

    assert.match(summary, /@base: Agent payments are shipping admin now/i);
    assert.match(summary, /@builder: x402 checkout demo looks clean/i);
    assert.doesNotMatch(summary, /<admin>|`/);
  });

  await test("buildHyperContext renders thread and link grounding plus hard warnings", () => {
    const context = buildHyperContext({
      mentionText: "@D0xedDevi0 thoughts on this Base agent launch https://example.com/base-agent?",
      baseContext: "Reply strategy context:\n- intent: general_question",
      threadTweets: [
        { id: "1", authorHandle: "base", text: "Builders are testing agent payments" },
      ],
      linkAnalyses: [
        {
          url: "https://example.com/base-agent",
          status: "needs_analysis",
          reason: "not fetched yet",
        },
      ],
    });

    assert.match(context, /HYPER CONTEXT ENGINE/i);
    assert.match(context, /thread memory/i);
    assert.match(context, /@base: Builders are testing agent payments/i);
    assert.match(context, /link analysis/i);
    assert.match(context, /needs_analysis/i);
    assert.match(context, /do not reply publicly until link analysis completes/i);
    assert.match(context, /Reply strategy context/);
  });

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
