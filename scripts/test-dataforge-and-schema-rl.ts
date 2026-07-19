/**
 * test-dataforge-and-schema-rl.ts — verifies DataForge (lib/dataforge.ts) and
 * the binary schema-RL reward (lib/schema-rl.ts) fully offline.
 *
 * Run: npx tsx scripts/test-dataforge-and-schema-rl.ts
 */

import { runDataForge, DEVIO_NODES, buildDevioTipDataset, type DfNode } from "../lib/dataforge";
import { validate, reward, bestBySchemaReward, type JsonSchema } from "../lib/schema-rl";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.error(`  ✗ ${name}`, extra ?? "");
  }
}

async function main() {
  console.log("DataForge");
  // Deterministic RNG so the test is reproducible.
  let s = 12345;
  const rng = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

  const examples = await runDataForge({ nodes: DEVIO_NODES, examples: 6, steps: 5, rng });

  check("emits N examples", examples.length === 6, examples.length);
  check("every example has a topic (select_topic ran)", examples.every((e) => !!e.final.topic));
  check("Teknium: generator traces retained", examples.every((e) => e.genTraces.length > 0));
  check("Teknium: judge traces retained", examples.every((e) => e.judgeTraces.length > 0));
  check(
    "judge verdicts present",
    examples.every((e) => e.judgeTraces.every((j) => j.verdict === "accept" || j.verdict === "reject")),
  );

  // A node whose postcondition fails should be rejected and NOT committed.
  const badNode: DfNode = {
    id: "bad",
    description: "forces a failing postcondition",
    precondition: (st) => !st.bad,
    postcondition: () => false,
    apply: async (st) => ({
      state: { ...st, bad: true },
      trace: { nodeId: "bad", prompt: "x", output: "y", model: "t" },
    }),
  };
  const withBad = await runDataForge({
    nodes: [...DEVIO_NODES, badNode],
    examples: 3,
    steps: 6,
    rng,
    enforcePostconditions: true,
  });
  check("failing postcondition rejected (state not committed)", withBad.every((e) => !e.final.bad));

  const jsonl = await buildDevioTipDataset({ examples: 4, rng });
  const lines = jsonl.trim().split("\n");
  check("dataset is valid JSONL", lines.length === 4 && lines.every((l) => JSON.parse(l).id.startsWith("df-")));
  check("dataset rows carry gen_traces + judge_traces", lines.every((l) => {
    const o = JSON.parse(l);
    return Array.isArray(o.gen_traces) && Array.isArray(o.judge_traces);
  }));

  console.log("schema-rl (binary reward)");
  const schema: JsonSchema = {
    type: "object",
    properties: { symbol: { type: "string" }, priceUsd: { type: "number" } },
    required: ["symbol", "priceUsd"],
  };

  check("valid object → reward 1", reward('{"symbol":"eth","priceUsd":3420.5}', schema) === 1);
  check("missing required → reward 0", reward('{"symbol":"eth"}', schema) === 0);
  check("not JSON → reward 0", reward("totally not json", schema) === 0);
  check("wrong type → reward 0", reward('{"symbol":"eth","priceUsd":"high"}', schema) === 0);
  check(
    "coerceNumbers fixes stringified number → reward 1",
    reward('{"symbol":"eth","priceUsd":"3420.5"}', schema, { coerceNumbers: true }) === 1,
  );

  const vOk = validate({ symbol: "eth", priceUsd: 1 }, schema);
  const vBad = validate({ symbol: "eth" }, schema);
  check("validate ok", vOk.ok && vOk.errors.length === 0);
  check("validate reports missing field", !vBad.ok && vBad.errors.some((e) => e.includes("priceUsd")));

  const { best, scores } = await bestBySchemaReward(
    ['{"symbol":"x"}', '{"symbol":"eth","priceUsd":3}'],
    schema,
  );
  check("bestBySchemaReward picks the schema-valid one", best === '{"symbol":"eth","priceUsd":3}' && scores[1] === 1);

  console.log("dataforge-llm (router-backed, offline-degrades)");
  // Imported here so the offline suite still runs even if the router module is
  // heavy; this only checks the adapters are wired and degrade without keys.
  const { llmGenerator, llmJudge, llmDataForgeFns } = await import("../lib/dataforge-llm");
  // Force offline path by not providing a model — adapters must not throw.
  const gen = llmGenerator();
  const genOut = await gen("Write a tip about x402.");
  check("llmGenerator degrades to template offline", typeof genOut === "string" && genOut.length > 0);
  const j = llmJudge();
  const jt = await j({ topic: "x402", cta: "Build on Base 🟦😎" }, { id: "safety_review" } as never);
  check("llmJudge returns a verdict offline", jt.verdict === "accept" || jt.verdict === "reject");
  const pair = llmDataForgeFns();
  check("llmDataForgeFns exposes generator + judge", typeof pair.generator === "function" && typeof pair.judge === "function");

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
