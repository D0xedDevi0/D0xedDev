import { strict as assert } from "node:assert";

import { callLlmWithFallback } from "../lib/llm-router.js";

function test(name: string, fn: () => void | Promise<void>): Promise<void> {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      console.log(`ok - ${name}`);
    })
    .catch((err) => {
      console.error(`not ok - ${name}`);
      throw err;
    });
}

function restoreEnv(previous: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

void (async () => {
  await test("local Ollama qwen model is reachable through app LLM router", async () => {
    const previous = {
      OLLAMA_BASE_URL: process.env.OLLAMA_BASE_URL,
      OLLAMA_MODEL: process.env.OLLAMA_MODEL,
      LLM_PROVIDER_ORDER: process.env.LLM_PROVIDER_ORDER,
      LLM_TIMEOUT_MS: process.env.LLM_TIMEOUT_MS,
      LLM_MAX_ATTEMPTS_PER_PROVIDER: process.env.LLM_MAX_ATTEMPTS_PER_PROVIDER,
    };

    process.env.OLLAMA_BASE_URL = "http://127.0.0.1:11434";
    process.env.OLLAMA_MODEL = "qwen2.5:7b";
    process.env.LLM_PROVIDER_ORDER = "ollama";
    process.env.LLM_TIMEOUT_MS = "120000";
    process.env.LLM_MAX_ATTEMPTS_PER_PROVIDER = "1";

    try {
      const result = await callLlmWithFallback(
        [{ role: "user", content: "Reply with exactly READY" }],
        { maxTokens: 16, temperature: 0 },
      );

      assert.equal(result.provider, "ollama");
      assert.equal(result.model, "qwen2.5:7b");
      assert.match(result.text.trim(), /READY/);
    } finally {
      restoreEnv(previous);
    }
  });

  // NOTE: the default model is now glm-5.2:cloud, which requires `ollama signin`
  // on the host daemon. Run this on the signed-in VPS, not in keyless CI.
  await test("app LLM router default Ollama model is the GLM cloud primary", async () => {
    const previous = {
      OLLAMA_BASE_URL: process.env.OLLAMA_BASE_URL,
      OLLAMA_MODEL: process.env.OLLAMA_MODEL,
      LLM_PROVIDER_ORDER: process.env.LLM_PROVIDER_ORDER,
      LLM_TIMEOUT_MS: process.env.LLM_TIMEOUT_MS,
      LLM_MAX_ATTEMPTS_PER_PROVIDER: process.env.LLM_MAX_ATTEMPTS_PER_PROVIDER,
    };

    process.env.OLLAMA_BASE_URL = "http://127.0.0.1:11434";
    delete process.env.OLLAMA_MODEL;
    process.env.LLM_PROVIDER_ORDER = "ollama";
    process.env.LLM_TIMEOUT_MS = "120000";
    process.env.LLM_MAX_ATTEMPTS_PER_PROVIDER = "1";

    try {
      const result = await callLlmWithFallback(
        [{ role: "user", content: "Reply with exactly READY" }],
        { maxTokens: 16, temperature: 0 },
      );

      assert.equal(result.provider, "ollama");
      assert.equal(result.model, "glm-5.2:cloud");
      assert.match(result.text.trim(), /READY/);
    } finally {
      restoreEnv(previous);
    }
  });

  console.log("llm router config checks passed");
})();
