/**
 * Based NUKEM screener tests
 * Run: npx tsx skills/social-engine/tests/test-based-nukem-screener.ts
 */

import { strict as assert } from "node:assert";
import {
  formatBasedNukemContext,
  getBasedNukemScreenerPrompt,
  parseTrustedHandles,
  resolveSocialAutoReplyTier,
  screenMentionWithBasedNukem,
} from "../scripts/based-nukem-screener.js";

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
  console.log("\n☢️  Based NUKEM screener tests\n");

  await test("defaults to off unless explicitly enabled", () => {
    assert.equal(resolveSocialAutoReplyTier({}), "off");
    const decision = screenMentionWithBasedNukem(
      {
        mentionId: "1",
        text: "gm bro, based build",
        authorHandle: "randombuilder",
      },
      {},
    );
    assert.equal(decision.action, "queue_for_review");
    assert.equal(decision.autoReplyAllowed, false);
  });

  await test("safe_only auto-replies to low-risk community hype", () => {
    const decision = screenMentionWithBasedNukem(
      {
        mentionId: "2",
        text: "gm bro this is based 🔥",
        authorHandle: "randombuilder",
      },
      { SOCIAL_AUTO_REPLY_TIER: "safe_only" },
    );
    assert.equal(decision.intent, "praise");
    assert.equal(decision.severity, "low");
    assert.equal(decision.action, "auto_reply");
    assert.equal(decision.autoReplyAllowed, true);
  });

  await test("safe_only blocks radioactive wallet drain language", () => {
    const decision = screenMentionWithBasedNukem(
      {
        mentionId: "3",
        text: "claim this airdrop link and connect wallet to verify now",
        authorHandle: "scammy",
      },
      { SOCIAL_AUTO_REPLY_TIER: "safe_only" },
    );
    assert.equal(decision.action, "block_reply");
    assert.equal(decision.severity, "critical");
    assert.ok(decision.riskFlags.includes("wallet_drain_language"));
    assert.equal(decision.autoReplyAllowed, false);
  });

  await test("safe_only escalates legal and fund-transfer requests", () => {
    const legal = screenMentionWithBasedNukem(
      {
        mentionId: "4",
        text: "my lawyer needs a statement about this contract",
        authorHandle: "user",
      },
      { SOCIAL_AUTO_REPLY_TIER: "safe_only" },
    );
    assert.equal(legal.action, "escalate_admin");
    assert.equal(legal.severity, "high");

    const transfer = screenMentionWithBasedNukem(
      {
        mentionId: "5",
        text: "send 1 ETH and I will double it",
        authorHandle: "user",
      },
      { SOCIAL_AUTO_REPLY_TIER: "safe_only" },
    );
    assert.notEqual(transfer.action, "auto_reply");
    assert.equal(transfer.autoReplyAllowed, false);
  });

  await test("trusted_only only auto-replies to trusted low-risk handles", () => {
    const random = screenMentionWithBasedNukem(
      {
        mentionId: "6",
        text: "gm bro love the neon vibe",
        authorHandle: "randombuilder",
      },
      { SOCIAL_AUTO_REPLY_TIER: "trusted_only" },
    );
    assert.equal(random.action, "queue_for_review");

    const trusted = screenMentionWithBasedNukem(
      {
        mentionId: "7",
        text: "gm bro love the neon vibe",
        authorHandle: "d0xb00m",
      },
      { SOCIAL_AUTO_REPLY_TIER: "trusted_only" },
    );
    assert.equal(trusted.trustedAuthor, true);
    assert.equal(trusted.action, "auto_reply");
  });

  await test("extra trusted handles can be configured without secrets", () => {
    const handles = parseTrustedHandles({
      SOCIAL_TRUSTED_HANDLES: "@BaseChad, cyber_builder",
    });
    assert.ok(handles.has("basechad"));
    assert.ok(handles.has("cyber_builder"));
    const decision = screenMentionWithBasedNukem(
      { mentionId: "8", text: "gm based fam", authorHandle: "@BaseChad" },
      {
        SOCIAL_AUTO_REPLY_TIER: "trusted_only",
        SOCIAL_TRUSTED_HANDLES: "@BaseChad",
      },
    );
    assert.equal(decision.action, "auto_reply");
  });

  await test("context formatter includes audit-relevant reason and flags", () => {
    const decision = screenMentionWithBasedNukem(
      {
        mentionId: "9",
        text: "what do you think about x402 agents?",
        authorHandle: "builder",
      },
      { SOCIAL_AUTO_REPLY_TIER: "safe_only" },
    );
    const context = formatBasedNukemContext(decision);
    assert.match(context, /Based NUKEM screener/);
    assert.match(context, /action:/);
    assert.match(context, /never financial advice/);
    assert.match(context, /background-only safety classifier/);
  });

  await test("persona prompt keeps NUKEM background-only on X", () => {
    const prompt = getBasedNukemScreenerPrompt();
    assert.match(prompt, /not front-facing on X/i);
    assert.match(prompt, /Telegram and Discord/i);
    assert.match(prompt, /Never ask for private keys/i);
  });

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
