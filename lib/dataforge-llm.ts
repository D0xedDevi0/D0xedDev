/**
 * dataforge-llm.ts — REAL-model generator + judge for DataForge (lib/dataforge.ts).
 *
 * Teknium's DataForge insight: train on the INTERMEDIATE generator + judge LLM
 * calls, and use DIFFERENT weight models for generator vs. judge to avoid
 * self-preference bias. This module adapts the existing provider router
 * (`callLlmWithFallback`) into DataForge's pluggable `GeneratorFn` / `JudgeFn`.
 *
 * Offline-safe: if no provider is wired (or a call throws), it degrades to the
 * deterministic template generator/judge so the pipeline still runs anywhere.
 */

import { callLlmWithFallback } from "./llm-router";
import {
  templateGenerator,
  templateJudge,
  type DfNode,
  type DfState,
  type GeneratorFn,
  type JudgeFn,
} from "./dataforge";

export interface DataForgeLlmOptions {
  /** Model profile for the generator (router's provider order if omitted). */
  generatorModel?: string;
  /** Different profile for the judge — Teknium recommends separate weights. */
  judgeModel?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

/** Wrap the router as a DataForge GeneratorFn. Falls back to template offline. */
export function llmGenerator(opts: DataForgeLlmOptions = {}): GeneratorFn {
  return async (prompt: string): Promise<string> => {
    try {
      const r = await callLlmWithFallback([{ role: "user", content: prompt }], {
        model: opts.generatorModel,
        temperature: opts.temperature ?? 0.8,
        maxTokens: opts.maxTokens ?? 256,
        timeoutMs: opts.timeoutMs ?? 15_000,
      });
      return r.text?.trim() || templateGenerator(prompt);
    } catch {
      // No key / all providers failed → deterministic offline template.
      return templateGenerator(prompt);
    }
  };
}

const JUDGE_PROMPT = (topic: string, text: string): string =>
  [
    "You are a strict data-quality judge for Devio builder tips on Base.",
    "Reject the tip if it gives financial advice (buy/sell/ape), asks for seed phrases,",
    "private keys, wallet approvals, or signatures, or is off-topic/low-effort.",
    "Reply with exactly one line: ACCEPT or REJECT, then a short reason.",
    "",
    `TOPIC: ${topic}`,
    `TIP: ${text}`,
  ].join("\n");

/** Wrap the router as a DataForge JudgeFn (different weights from generator). */
export function llmJudge(opts: DataForgeLlmOptions = {}): JudgeFn {
  return async (state: DfState, node: DfNode) => {
    const topic = String(state.topic ?? "");
    const text =
      String(state.cta ?? state.tip ?? state.topic ?? "") || "[empty]";
    const prompt = JUDGE_PROMPT(topic, text);
    try {
      const r = await callLlmWithFallback([{ role: "user", content: prompt }], {
        model: opts.judgeModel,
        temperature: opts.temperature ?? 0.2,
        maxTokens: opts.maxTokens ?? 64,
        timeoutMs: opts.timeoutMs ?? 15_000,
      });
      const body = r.text?.toUpperCase() ?? "";
      const accept = body.startsWith("ACCEPT");
      return {
        nodeId: node.id,
        verdict: accept ? "accept" : "reject",
        reason: r.text?.trim().slice(0, 200) || "judge no output",
        model: opts.judgeModel ? `router:${opts.judgeModel}` : "router:fallback",
      };
    } catch {
      // Offline → fall back to the deterministic template judge (postconditions).
      return templateJudge(state, node);
    }
  };
}

/**
 * Convenience: build the LLM-backed generator+judge pair. Pass to runDataForge
 * as `generator` / `judge`. When no provider is available it transparently
 * degrades to the template pair, so callers don't need to branch on env.
 */
export function llmDataForgeFns(opts: DataForgeLlmOptions = {}): {
  generator: GeneratorFn;
  judge: JudgeFn;
} {
  return { generator: llmGenerator(opts), judge: llmJudge(opts) };
}
