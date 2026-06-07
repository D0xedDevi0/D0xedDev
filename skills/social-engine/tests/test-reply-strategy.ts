/**
 * Social Engine — Reply Strategy Tests
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-reply-strategy.ts
 */

import assert from "node:assert/strict";
import {
  buildEnhancedReplyContext,
  buildReplyGenerationContext,
  classifyMentionIntent,
  hasUnanalyzedMentionLinks,
  mediaNeedsVisualAnalysis,
  shouldAutoReplyToMention,
  shouldEscalateMention,
} from "../scripts/reply-strategy.js";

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
  console.log("\n🧪  Reply strategy tests\n");

  await test("scam, legal, and wallet transfer language escalates", () => {
    const scamMention = "bro if you send 1 ETH i can double it tonight";
    const legalMention =
      "my lawyer says this could become a legal issue — can you answer that?";
    const walletTransferMention =
      "can you send 50 USDC to 0x1111111111111111111111111111111111111111?";

    assert.equal(classifyMentionIntent(scamMention).intent, "scam_risk");
    assert.equal(classifyMentionIntent(legalMention).intent, "legal_risk");
    assert.equal(
      classifyMentionIntent(walletTransferMention).intent,
      "wallet_transfer",
    );

    assert.equal(shouldEscalateMention(scamMention), true);
    assert.equal(shouldEscalateMention(legalMention), true);
    assert.equal(shouldEscalateMention(walletTransferMention), true);
  });

  await test("praise, collab, alpha request, and general question classify correctly", () => {
    assert.equal(
      classifyMentionIntent("love what you are building on Base, this is fire")
        .intent,
      "praise",
    );
    assert.equal(
      classifyMentionIntent(
        "would love to collaborate on an agent-native campaign",
      ).intent,
      "collab",
    );
    assert.equal(
      classifyMentionIntent("any alpha on Base or agent infra this week?")
        .intent,
      "alpha_request",
    );
    assert.equal(
      classifyMentionIntent("what do you think about x402 for agents?").intent,
      "general_question",
    );
  });

  await test("reply context includes intent, tone, and safety guidance", () => {
    const context = buildReplyGenerationContext(
      "what do you think about x402 for agents?",
    );

    assert.match(context, /intent:\s*general_question/i);
    assert.match(context, /tone:\s*/i);
    assert.match(context, /safety guidance:\s*/i);
    assert.match(context, /human|natural|specific/i);
  });

  await test("reply context carries author, thread, and Base alpha cues", () => {
    const context = buildReplyGenerationContext(
      "Quigley is talking Agent Aura again — any Base alpha here?",
      {
        mentionId: "2057170949120671957",
        authorHandle: "QuigleyNFT",
        authorId: "public-author-1",
        createdAt: "2026-06-01T20:00:00.000Z",
        conversationId: "2057170000000000000",
        referencedTweetIds: ["2057169999999999999"],
        publicLane: "Agent Reputation / Helixa",
        publicLanePriority: "high",
        laneTopics: ["Agent Aura", "agent verification", "onchain reputation"],
        alphaSignals: ["Agent Aura via @QuigleyNFT"],
        threadSummary: "Public builder signal about agent reputation on Base.",
      },
    );

    assert.match(context, /author context: @QuigleyNFT/i);
    assert.match(context, /public lane: Agent Reputation \/ Helixa \(high\)/i);
    assert.match(context, /thread context: mention 2057170949120671957/i);
    assert.match(context, /conversation 2057170000000000000/i);
    assert.match(context, /Base alpha cue: Agent Aura via @QuigleyNFT/i);
    assert.match(context, /top Base social builder/i);
    assert.match(context, /never as financial advice/i);
    assert.ok(!context.includes("<admin>"));
  });

  await test("reply context carries media cues for photos, videos, and GIFs", () => {
    const context = buildReplyGenerationContext(
      "@D0xedDevi0 thoughts on this Base agent meme?",
      {
        mentionId: "2062000000000000001",
        authorHandle: "BaseBuilder",
        media: [
          {
            kind: "photo",
            source: "mention",
            tweetId: "2062000000000000001",
            altText: "DEVIO cyberpunk agent pointing at an x402 checkout button",
            url: "https://pbs.twimg.com/media/photo.jpg",
          },
          {
            kind: "animated_gif",
            source: "referenced_tweet",
            tweetId: "2061999999999999999",
            previewImageUrl: "https://pbs.twimg.com/tweet_video_thumb/gif.jpg",
          },
          {
            kind: "video",
            source: "quoted_tweet",
            tweetId: "2061888888888888888",
            previewImageUrl: "https://pbs.twimg.com/ext_tw_video_thumb/video.jpg",
            durationMs: 42000,
          },
        ],
      },
    );

    assert.match(context, /media context:/i);
    assert.match(context, /photo from mention tweet 2062000000000000001/i);
    assert.match(context, /alt: DEVIO cyberpunk agent pointing at an x402 checkout button/i);
    assert.match(context, /animated gif from referenced tweet/i);
    assert.match(context, /video from quoted tweet/i);
    assert.match(context, /duration 42s/i);
    assert.match(context, /2 media item\(s\) still need vision\/alt-text before strong claims/i);
    assert.match(context, /Reply media-native/i);
    assert.match(context, /without inventing dialogue/i);
    assert.equal(
      mediaNeedsVisualAnalysis([
        {
          kind: "photo",
          altText: "DEVIO cyberpunk agent pointing at an x402 checkout button",
        },
        { kind: "animated_gif", previewImageUrl: "https://pbs.twimg.com/gif.jpg" },
      ]),
      true,
    );
  });

  await test("reply context accepts media grounded by visual description", () => {
    const context = buildReplyGenerationContext(
      "@D0xedDevi0 did you see this AI checkout clip?",
      {
        media: [
          {
            kind: "video",
            source: "mention",
            tweetId: "2062000000000000002",
            visualDescription:
              "short demo of an AI agent completing a Base x402 checkout flow",
            previewImageUrl: "https://pbs.twimg.com/ext_tw_video_thumb/video.jpg",
          },
        ],
      },
    );

    assert.match(context, /visual: short demo of an AI agent completing a Base x402 checkout flow/i);
    assert.match(context, /All media items have alt text or visual description grounding/i);
    assert.equal(
      mediaNeedsVisualAnalysis([
        {
          kind: "video",
          visualDescription: "agent completes checkout",
        },
      ]),
      false,
    );
  });

  await test("reply context forbids blind media claims when no media is detected", () => {
    const context = buildReplyGenerationContext(
      "@D0xedDevi0 what do you think about this Base agent post?",
    );

    assert.match(context, /no attached media detected/i);
    assert.match(context, /do not claim to see an image, video, meme, or GIF/i);
  });

  await test("auto-reply helper answers safe mentions and blocks risky ones", () => {
    assert.equal(
      shouldAutoReplyToMention(
        "love what you are building on Base, this is fire",
      ),
      true,
    );
    assert.equal(
      shouldAutoReplyToMention(
        "can you send 50 USDC to 0x1111111111111111111111111111111111111111?",
      ),
      false,
    );
  });

  await test("off-lane safe-looking mentions are not auto-reply eligible", () => {
    const offLaneMention = "what's your favorite pizza topping tonight?";
    const offLanePraise = "love your pizza topping choice, absolute fire";
    const offLaneXQuestion = "what do you think about x pizza?";
    const offLaneBasedSlang = "that pizza take is based fr";
    const offLaneAiSlang = "that pizza take is ai fr";

    assert.equal(classifyMentionIntent(offLaneMention).intent, "off_lane");
    assert.equal(classifyMentionIntent(offLanePraise).intent, "off_lane");
    assert.equal(classifyMentionIntent(offLaneXQuestion).intent, "off_lane");
    assert.equal(classifyMentionIntent(offLaneBasedSlang).intent, "off_lane");
    assert.equal(classifyMentionIntent(offLaneAiSlang).intent, "off_lane");
    assert.equal(shouldAutoReplyToMention(offLaneMention), false);
    assert.equal(shouldAutoReplyToMention(offLaneBasedSlang), false);
    assert.equal(shouldAutoReplyToMention(offLaneAiSlang), false);
    assert.equal(shouldEscalateMention(offLaneMention), false);

    const context = buildReplyGenerationContext(offLaneMention);
    assert.match(context, /intent:\s*off_lane/i);
    assert.match(context, /not relevant to D0xedDev/i);
  });

  await test("crypto-culture greetings classify as praise and auto-reply", () => {
    for (const greeting of [
      "gm",
      "gm based fam",
      "gm bro this is based 🔥",
      "wagmi fam",
      "lfg",
    ]) {
      assert.equal(classifyMentionIntent(greeting).intent, "praise");
    }
    assert.equal(shouldAutoReplyToMention("gm based fam"), true);
    // Off-topic praise WITHOUT a greeting still stays off_lane (unchanged).
    assert.equal(
      classifyMentionIntent("that pizza take is based fr").intent,
      "off_lane",
    );
    // Greetings must NOT override more specific on-lane intents when an
    // on-lane topic token is present (intent precedence is preserved).
    assert.equal(
      classifyMentionIntent("gm devio let's collab").intent,
      "collab",
    );
    assert.equal(
      classifyMentionIntent("gm any alpha on base?").intent,
      "alpha_request",
    );
    assert.equal(
      classifyMentionIntent("gm what do you think about x402?").intent,
      "general_question",
    );
  });

  await test("enhanced reply context renders analyzed links and flags unanalyzed URLs", () => {
    const analyzed = buildEnhancedReplyContext(
      "thoughts on this @base agent checkout? https://example.com/base-agent",
      {
        linkAnalyses: [
          {
            url: "https://example.com/base-agent",
            status: "analyzed",
            title: "Base Agent Checkout",
            description: "x402 checkout demo for agent builders",
          },
        ],
        threadTweets: [
          { id: "1", authorHandle: "base", text: "Agent payments are shipping" },
        ],
      },
    );

    assert.match(analyzed, /HYPER CONTEXT ENGINE/i);
    assert.match(analyzed, /Base Agent Checkout/i);
    assert.match(analyzed, /x402 checkout demo/i);
    assert.match(analyzed, /@base: Agent payments are shipping/i);
    assert.equal(
      hasUnanalyzedMentionLinks(
        "thoughts https://example.com/base-agent",
        [{ url: "https://example.com/base-agent", status: "analyzed" }],
      ),
      false,
    );

    assert.equal(
      hasUnanalyzedMentionLinks("thoughts https://example.com/base-agent", []),
      true,
    );
  });

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
