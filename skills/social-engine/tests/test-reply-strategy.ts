/**
 * Social Engine — Reply Strategy Tests
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-reply-strategy.ts
 */

import assert from "node:assert/strict";
import {
  buildReplyGenerationContext,
  classifyMentionIntent,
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

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
