/**
 * Social Engine — /model command + model registry tests
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-telegram-model-command.ts
 */

import assert from "node:assert/strict";
import {
  handleTelegramModelCommand,
  parseTelegramCommand,
} from "../scripts/based-nukem-telegram-adapter.js";
import {
  findSelectableModel,
  formatModelMenu,
  isModelConfigured,
  isSelectableModelId,
  SELECTABLE_MODELS,
} from "../scripts/model-registry.js";

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn();
    passed += 1;
    console.log(`  ✅  ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`  ❌  ${name}`);
    console.error(err);
  }
}

async function main(): Promise<void> {
  console.log("\n☢️  Telegram /model command tests\n");

  await test("registry includes the full Claude lineup plus one per provider", () => {
    const ids = SELECTABLE_MODELS.map((m) => m.id);
    assert.ok(ids.includes("claude-haiku-4-5"));
    assert.ok(ids.includes("claude-sonnet-4-6"));
    assert.ok(ids.includes("claude-opus-4-8"));
    assert.ok(ids.includes("deepseek/deepseek-chat"));
    assert.ok(ids.includes("llama-3.3-70b-versatile"));
    assert.ok(ids.includes("grok-2-latest"));
    assert.ok(ids.includes("qwen2.5:7b"));
    // No duplicate ids.
    assert.equal(new Set(ids).size, ids.length);
  });

  await test("findSelectableModel resolves ids and aliases case-insensitively", () => {
    assert.equal(findSelectableModel("haiku")?.id, "claude-haiku-4-5");
    assert.equal(findSelectableModel("CLAUDE-OPUS-4-8")?.id, "claude-opus-4-8");
    assert.equal(findSelectableModel("grok")?.id, "grok-2-latest");
    assert.equal(findSelectableModel("nope"), undefined);
    assert.equal(isSelectableModelId("claude-sonnet-4-6"), true);
    assert.equal(isSelectableModelId("gpt-4"), false);
  });

  await test("isModelConfigured tracks provider keys; local is always ready", () => {
    const claude = findSelectableModel("haiku")!;
    const ollama = findSelectableModel("ollama")!;
    assert.equal(isModelConfigured(claude, {}), false);
    assert.equal(isModelConfigured(claude, { ANTHROPIC_API_KEY: "sk-ant" }), true);
    assert.equal(isModelConfigured(ollama, {}), true); // local, no key needed
  });

  await test("formatModelMenu marks the active model and provider readiness", () => {
    const menu = formatModelMenu("claude-haiku-4-5", { ANTHROPIC_API_KEY: "sk-ant" });
    assert.match(menu, /active: Claude Haiku 4\.5 \(claude-haiku-4-5\)/);
    assert.match(menu, /✅ claude-haiku-4-5 — Claude Haiku 4\.5 \[ready\]/);
    // Provider without a key shows [no key].
    assert.match(menu, /grok-2-latest — Grok 2 \(xAI\) \[no key\]/);
  });

  await test("parseTelegramCommand recognizes /model list and set forms", () => {
    assert.deepEqual(parseTelegramCommand("/model", "D0xDevbot"), {
      kind: "model-list",
    });
    assert.deepEqual(parseTelegramCommand("/model haiku", "D0xDevbot"), {
      kind: "model-set",
      query: "haiku",
    });
    // Group-chat suffix targeting this bot.
    assert.deepEqual(parseTelegramCommand("/model@D0xDevbot opus", "D0xDevbot"), {
      kind: "model-set",
      query: "opus",
    });
    // Command for a different bot is ignored.
    assert.equal(parseTelegramCommand("/model@OtherBot opus", "D0xDevbot"), null);
    // Non-/model input is ignored.
    assert.equal(parseTelegramCommand("gm nukem", "D0xDevbot"), null);
    assert.equal(parseTelegramCommand("/start", "D0xDevbot"), null);
  });

  await test("handleTelegramModelCommand sets valid models and rejects unknowns", () => {
    const list = handleTelegramModelCommand({ kind: "model-list" }, "claude-haiku-4-5", {
      ANTHROPIC_API_KEY: "sk-ant",
    });
    assert.match(list.replyText, /NUKEM model menu/);
    assert.equal(list.selectedModel, undefined);

    const set = handleTelegramModelCommand(
      { kind: "model-set", query: "opus" },
      "claude-haiku-4-5",
      { ANTHROPIC_API_KEY: "sk-ant" },
    );
    assert.equal(set.selectedModel, "claude-opus-4-8");
    assert.match(set.replyText, /Model set to Claude Opus 4\.8/);

    const unknown = handleTelegramModelCommand(
      { kind: "model-set", query: "gpt-9" },
      "claude-haiku-4-5",
    );
    assert.equal(unknown.selectedModel, undefined);
    assert.match(unknown.replyText, /Unknown model "gpt-9"/);

    // Valid model whose provider key is missing → selected, but warned.
    const noKey = handleTelegramModelCommand(
      { kind: "model-set", query: "grok" },
      "claude-haiku-4-5",
      {},
    );
    assert.equal(noKey.selectedModel, "grok-2-latest");
    assert.match(noKey.replyText, /XAI_API_KEY is not set/);
  });

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
