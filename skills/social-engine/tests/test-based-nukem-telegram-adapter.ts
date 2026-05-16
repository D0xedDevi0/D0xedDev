import { strict as assert } from "node:assert";
import {
  classifyTelegramUpdateWithBasedNukem,
  formatTelegramNukemAudit,
  getBasedNukemTelegramPrompt,
  isTelegramMessageAddressedToNukem,
  parseAllowedChatIds,
  resolveBasedNukemTelegramToken,
  sendTelegramMessage,
} from "../scripts/based-nukem-telegram-adapter.js";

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
  console.log("\n☢️  Based NUKEM Telegram adapter tests\n");

  await test("resolves Based NUKEM token aliases without exposing values", () => {
    assert.equal(
      resolveBasedNukemTelegramToken({ BASED_NUKEM_TELEGRAM_BOT_TOKEN: "a" }),
      "a",
    );
    assert.equal(
      resolveBasedNukemTelegramToken({ TELEGRAM_BASED_NUKEM_BOT_TOKEN: "b" }),
      "b",
    );
    assert.equal(
      resolveBasedNukemTelegramToken({ NUKEM_TELEGRAM_BOT_TOKEN: "c" }),
      "c",
    );
    assert.equal(
      resolveBasedNukemTelegramToken({ TELEGRAM_BOT_TOKEN: "d" }),
      undefined,
    );
    assert.equal(
      resolveBasedNukemTelegramToken({
        TELEGRAM_BOT_TOKEN: "d",
        BASED_NUKEM_TELEGRAM_ALLOW_GENERIC_TOKEN: "true",
      }),
      "d",
    );
  });

  await test("parses allowed chats compactly", () => {
    const chats = parseAllowedChatIds(" -1001,42, ,abc ");
    assert.ok(chats.has("-1001"));
    assert.ok(chats.has("42"));
    assert.ok(chats.has("abc"));
    assert.equal(chats.size, 3);
  });

  await test("detects direct mention and reply addressing", () => {
    assert.equal(
      isTelegramMessageAddressedToNukem(
        { message_id: 1, text: "yo @BasedNUKEMbot scan this" },
        "BasedNUKEMbot",
      ),
      true,
    );
    assert.equal(
      isTelegramMessageAddressedToNukem(
        { message_id: 2, text: "yo", reply_to_message: { from: { id: 99 } } },
        "BasedNUKEMbot",
        99,
      ),
      true,
    );
    assert.equal(
      isTelegramMessageAddressedToNukem(
        { message_id: 3, text: "yo random" },
        "BasedNUKEMbot",
        99,
      ),
      false,
    );
  });

  await test("classifies addressed safe message as dry-run ack only", () => {
    const entry = classifyTelegramUpdateWithBasedNukem(
      {
        update_id: 10,
        message: {
          message_id: 99,
          text: "@BasedNUKEMbot gm bro stay based",
          chat: { id: -100123, type: "supergroup" },
          from: { id: 7, username: "builder" },
        },
      },
      { botUsername: "BasedNUKEMbot", botId: 123, dryRun: true },
    );
    assert.ok(entry);
    assert.equal(entry?.decision.action, "auto_reply");
    assert.equal(entry?.wouldAck, true);
    assert.equal(entry?.wouldReply, false);
    assert.equal(entry?.policyMode, "mention-only");
  });

  await test("ignores unaddressed messages outside open/allowlist mode", () => {
    const entry = classifyTelegramUpdateWithBasedNukem(
      {
        update_id: 11,
        message: {
          message_id: 100,
          text: "gm room",
          chat: { id: -100123 },
          from: { id: 8 },
        },
      },
      { botUsername: "BasedNUKEMbot", botId: 123, dryRun: true },
    );
    assert.equal(entry, null);
  });

  await test("blocks scam-like messages and emits minimal audit fields", () => {
    const entry = classifyTelegramUpdateWithBasedNukem(
      {
        update_id: 12,
        message: {
          message_id: 101,
          text: "@BasedNUKEMbot claim this airdrop link and connect wallet now",
          chat: { id: -100123 },
          from: { id: 9, username: "scammy" },
        },
      },
      { botUsername: "BasedNUKEMbot", botId: 123, dryRun: true },
    );
    assert.ok(entry);
    assert.equal(entry?.decision.action, "block_reply");
    const audit = formatTelegramNukemAudit(entry!);
    assert.match(audit, /"classifier_label":"block_reply"/);
    assert.doesNotMatch(audit, /claim this airdrop/);
  });

  await test("sendMessage is dry-run by default and does not require approval", async () => {
    const result = await sendTelegramMessage({
      token: "not-used",
      chatId: "1",
      text: "test",
      dryRun: true,
    });
    assert.equal(result.dryRun, true);
    assert.equal(result.ok, true);
  });

  await test("telegram persona prompt is front-facing but safety-bounded", () => {
    const prompt = getBasedNukemTelegramPrompt();
    assert.match(prompt, /You may speak as Based NUKEM on telegram/i);
    assert.match(prompt, /Never ask for private keys/i);
  });

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
