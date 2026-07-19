/**
 * emit-devio-dataset.ts — run the DataForge pipeline and write a real Devio
 * SFT dataset (JSONL with gen_traces + judge_traces) to data/devio-sft-tips.jsonl.
 *
 * Offline by default (deterministic template generator/judge — no API keys).
 * Set MODEL=<provider-profile> to use the REAL LLM backend (router fallback):
 *   MODEL=groq npx tsx scripts/emit-devio-dataset.ts
 *
 * Run: npx tsx scripts/emit-devio-dataset.ts
 */

import { writeFileSync, mkdirSync } from "node:fs";
import { buildDevioTipDataset, runDataForge, DEVIO_NODES } from "../lib/dataforge";
import { llmDataForgeFns } from "../lib/dataforge-llm";

async function main() {
  const EXAMPLES = 30;
  const MODEL = process.env.MODEL || "";
  console.log(
    `Generating ${EXAMPLES} DataForge examples (Devio SFT) — backend: ${
      MODEL ? `LLM(${MODEL})` : "offline-template"
    }`,
  );

  const llm = MODEL ? llmDataForgeFns({ generatorModel: MODEL, judgeModel: MODEL }) : {};

  // 1) Emit the SFT JSONL (each row carries gen_traces + judge_traces).
  const jsonl = await buildDevioTipDataset({
    examples: EXAMPLES,
    generator: llm.generator,
    judge: llm.judge,
  });
  mkdirSync("data", { recursive: true });
  writeFileSync("data/devio-sft-tips.jsonl", jsonl, "utf8");

  // 2) Re-run to gather stats (same pipeline, different view).
  let s = 999;
  const rng = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const examples = await runDataForge({
    nodes: DEVIO_NODES,
    examples: EXAMPLES,
    steps: 5,
    rng,
    generator: llm.generator,
    judge: llm.judge,
  });

  const categories = new Map<string, number>();
  let totalGen = 0;
  let totalJudge = 0;
  let accepted = 0;
  for (const e of examples) {
    const cat = String(e.final.category ?? "uncategorized");
    categories.set(cat, (categories.get(cat) ?? 0) + 1);
    totalGen += e.genTraces.length;
    totalJudge += e.judgeTraces.length;
    if (e.judgeTraces.length > 0 && e.judgeTraces.every((j) => j.verdict === "accept")) accepted++;
  }

  const lines = jsonl.trim().split("\n");
  const sample = JSON.parse(lines[0]);

  console.log(`\n✅ Wrote ${lines.length} rows → data/devio-sft-tips.jsonl`);
  console.log(`   avg gen_traces/example: ${(totalGen / examples.length).toFixed(2)}`);
  console.log(`   avg judge_traces/example: ${(totalJudge / examples.length).toFixed(2)}`);
  console.log(`   fully-judged-accept: ${accepted}/${examples.length}`);
  console.log(`   category spread:`);
  for (const [cat, n] of [...categories.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`     - ${cat}: ${n}`);
  }
  console.log(`\n📌 Sample row (id=${sample.id}):`);
  console.log(JSON.stringify(sample, null, 2).slice(0, 900));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
