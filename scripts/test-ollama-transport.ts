/**
 * Unit tests for resolveOllamaCloudConfig (lib/llm-router) — pure, no network.
 * Run: npm run test:ollama-transport
 */
import { strict as assert } from "node:assert";
import { resolveOllamaCloudConfig } from "../lib/llm-router.js";

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

check("OLLAMA_API_KEY -> Ollama Cloud OpenAI endpoint", () => {
  const c = resolveOllamaCloudConfig({ OLLAMA_API_KEY: "sk-ollama-x" });
  assert.equal(c.useCloud, true);
  assert.equal(c.baseUrl, "https://ollama.com/v1");
});

check("OLLAMA_CLOUD_BASE_URL overrides the cloud endpoint", () => {
  const c = resolveOllamaCloudConfig({
    OLLAMA_API_KEY: "sk-ollama-x",
    OLLAMA_CLOUD_BASE_URL: "https://api.ollama.com/v1",
  });
  assert.equal(c.useCloud, true);
  assert.equal(c.baseUrl, "https://api.ollama.com/v1");
});

check("no key -> local daemon native path", () => {
  const c = resolveOllamaCloudConfig({});
  assert.equal(c.useCloud, false);
  assert.equal(c.baseUrl, "http://localhost:11434");
});

check("no key + OLLAMA_BASE_URL override is honored", () => {
  const c = resolveOllamaCloudConfig({
    OLLAMA_BASE_URL: "http://10.0.0.5:11434",
  });
  assert.equal(c.useCloud, false);
  assert.equal(c.baseUrl, "http://10.0.0.5:11434");
});

check("blank/whitespace key is treated as no key", () => {
  const c = resolveOllamaCloudConfig({ OLLAMA_API_KEY: "   " });
  assert.equal(c.useCloud, false);
  assert.equal(c.baseUrl, "http://localhost:11434");
});

console.log(`\nollama-transport: ${passed} passed, 0 failed`);
