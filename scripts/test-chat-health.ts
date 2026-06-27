/**
 * Unit tests for the Devio chat health model (app/api/devio-chat/health).
 * Run: npm run test:chat-health
 */
import { strict as assert } from "node:assert";
import { buildChatHealth } from "../app/api/devio-chat/health/health-model";

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

check("no provider keys -> enabled but not ready", () => {
  const h = buildChatHealth({});
  assert.equal(h.enabled, true);
  assert.equal(h.ready, false);
  assert.equal(h.providersConfigured.openrouter, false);
  assert.equal(h.openRouterKeyCount, 0);
  assert.equal(h.rateLimitPerMinute, 10);
  assert.equal(h.providersConfigured.nous, false);
  assert.deepEqual(h.providerOrder, [
    "ollama",
    "nous",
    "groq",
    "openrouter",
    "ollama_local",
    "anthropic",
    "xai",
  ]);
});

check("a Nous (Hermes-4) key makes the chat ready", () => {
  const h = buildChatHealth({ NOUS_API_KEY: "sk-nous-x" });
  assert.equal(h.ready, true);
  assert.equal(h.providersConfigured.nous, true);
});

check("an OpenRouter key makes the chat ready", () => {
  const h = buildChatHealth({ OPENROUTER_API_KEY: "sk-or-x" });
  assert.equal(h.ready, true);
  assert.equal(h.providersConfigured.openrouter, true);
  assert.equal(h.openRouterKeyCount, 1);
});

check("an Anthropic (Claude) key makes the chat ready", () => {
  const h = buildChatHealth({ ANTHROPIC_API_KEY: "sk-ant-x" });
  assert.equal(h.ready, true);
  assert.equal(h.providersConfigured.anthropic, true);
});

check("OPENROUTER_API_KEYS rotation pool is counted", () => {
  const h = buildChatHealth({ OPENROUTER_API_KEYS: "a, b ,c" });
  assert.equal(h.openRouterKeyCount, 3);
  assert.equal(h.ready, true);
});

check("local Ollama alone does not make the chat ready", () => {
  // No cloud key set; ollama is always "available" but can't answer on serverless.
  const h = buildChatHealth({});
  assert.equal(h.providersConfigured.ollama, true);
  assert.equal(h.ready, false);
});

check("DEVIO_CHAT_ENABLED=false forces not-ready even with a key", () => {
  const h = buildChatHealth({ DEVIO_CHAT_ENABLED: "false", XAI_API_KEY: "xai-x" });
  assert.equal(h.enabled, false);
  assert.equal(h.ready, false);
  assert.equal(h.providersConfigured.xai, true);
});

check("custom provider order + rate limit are reflected", () => {
  const h = buildChatHealth({
    LLM_PROVIDER_ORDER: "openrouter,xai",
    DEVIO_CHAT_RATE_LIMIT: "25",
    GROQ_API_KEY: "g",
  });
  assert.deepEqual(h.providerOrder, ["openrouter", "xai"]);
  assert.equal(h.rateLimitPerMinute, 25);
  assert.equal(h.providersConfigured.groq, true);
});

check("never leaks a key value into the response", () => {
  const json = JSON.stringify(
    buildChatHealth({
      OPENROUTER_API_KEY: "sk-or-SHOULD-NOT-APPEAR",
      XAI_API_KEY: "xai-SHOULD-NOT-APPEAR",
      GROQ_API_KEY: "gsk-SHOULD-NOT-APPEAR",
      ANTHROPIC_API_KEY: "sk-ant-SHOULD-NOT-APPEAR",
      NOUS_API_KEY: "sk-nous-SHOULD-NOT-APPEAR",
    }),
  );
  assert.ok(!json.includes("SHOULD-NOT-APPEAR"), "secret value leaked into health JSON");
});

console.log(`\nchat-health: ${passed} passed, 0 failed`);
