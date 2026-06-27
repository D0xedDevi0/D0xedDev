/**
 * Smoke-verify the live LLM providers — the Plane B go-live gate.
 *
 * Exercises the REAL router path (lib/llm-router) for each provider with your
 * configured keys and reports pass/fail, latency, and a sample completion. Run
 * on the VPS (or any box that has the keys) BEFORE flipping social crons off
 * dry-run:
 *
 *   npm run verify:llm
 *   npx tsx scripts/verify-llm-providers.ts
 *
 * Exit code is non-zero unless the primary (GLM-5.2 cloud) AND the secondary
 * (Nous Hermes-4) both answer — so it can gate a deploy step.
 */
import { callLlmWithFallback, getLlmCostUsd } from "../lib/llm-router.js";

/**
 * Best-effort load of a local .env (convenience when running off the VPS). On
 * the VPS the keys are already in process.env, so a missing dotenv is not fatal.
 */
async function loadLocalEnv(): Promise<void> {
  try {
    const mod = await import(
      "../skills/social-engine/scripts/env-loader.js"
    );
    mod.loadRuntimeEnv();
  } catch {
    // dotenv/env-loader unavailable — rely on the ambient process env.
  }
}

type ProbeResult = {
  label: string;
  ok: boolean;
  provider?: string;
  model?: string;
  latencyMs: number;
  sample?: string;
  error?: string;
};

const PROMPT = "Reply with exactly: READY";

const DEFAULT_ORDER =
  "ollama,nous,groq,openrouter,ollama_local,anthropic,xai";

/** Run one call through the router pinned to a specific provider order. */
async function probe(label: string, order: string): Promise<ProbeResult> {
  const prev = process.env.LLM_PROVIDER_ORDER;
  process.env.LLM_PROVIDER_ORDER = order;
  const started = Date.now();
  try {
    const res = await callLlmWithFallback([{ role: "user", content: PROMPT }], {
      maxTokens: 24,
      temperature: 0,
      timeoutMs: 30_000,
    });
    return {
      label,
      ok: true,
      provider: res.provider,
      model: res.model,
      latencyMs: Date.now() - started,
      sample: res.text.trim().slice(0, 80),
    };
  } catch (err) {
    return {
      label,
      ok: false,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    if (prev === undefined) delete process.env.LLM_PROVIDER_ORDER;
    else process.env.LLM_PROVIDER_ORDER = prev;
  }
}

function format(r: ProbeResult): string {
  if (r.ok) {
    return `✅ ${r.label} — ${r.provider}/${r.model} ${r.latencyMs}ms — "${r.sample}"`;
  }
  return `❌ ${r.label} — FAILED (${r.latencyMs}ms): ${r.error}`;
}

async function main(): Promise<void> {
  await loadLocalEnv();
  console.log("\n☢️  D0xedDev LLM provider verifier\n");

  // Env presence only — never print key values.
  const present = (k: string) => (process.env[k] ? "set" : "MISSING");
  console.log(
    `  env: OLLAMA_API_KEY=${present("OLLAMA_API_KEY")}  ` +
      `NOUS_API_KEY=${present("NOUS_API_KEY")}`,
  );
  console.log(
    `  models: OLLAMA_MODEL=${process.env.OLLAMA_MODEL || "glm-5.2:cloud"}  ` +
      `NOUS_MODEL=${process.env.NOUS_MODEL || "Hermes-4-405B"}\n`,
  );

  const glm = await probe("GLM-5.2 (Ollama Cloud)", "ollama");
  const nous = await probe("Nous Hermes-4", "nous");
  const chain = await probe(
    "Default chain (first healthy)",
    process.env.LLM_PROVIDER_ORDER || DEFAULT_ORDER,
  );

  console.log([glm, nous, chain].map(format).join("\n"));

  const cost = getLlmCostUsd();
  if (cost > 0) console.log(`\n  tracked spend this run: $${cost.toFixed(4)}`);

  const goLiveReady = glm.ok && nous.ok;
  console.log(
    `\n  go-live gate: ${
      goLiveReady
        ? "✅ PASS — primary + secondary both healthy"
        : "❌ HOLD — fix the ❌ providers before dropping dry-run"
    }\n`,
  );
  if (!goLiveReady) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
