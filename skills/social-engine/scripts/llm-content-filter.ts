/**
 * Social Engine — LLM Content Filter
 *
 * LLM-powered content safety evaluator for D0xedDev's social engine.
 * Uses the multi-provider LLM router to evaluate crypto/DeFi social content
 * for safety risks including scams, harassment, and misinformation.
 *
 * Exports:
 *   evaluateContentWithLlm(text) → Promise<LlmFilterResult>
 */

import * as llmRouterModule from "../../../lib/llm-router.js";
import type {
  LlmCallOptions,
  LlmMessage,
  LlmResponse,
} from "../../../lib/llm-router.js";

type LlmRouterCompatModule = typeof llmRouterModule & {
  default?: typeof llmRouterModule;
};

const llmRouter =
  (llmRouterModule as LlmRouterCompatModule).default ?? llmRouterModule;
const callLlmWithFallback = llmRouter.callLlmWithFallback as (
  messages: LlmMessage[],
  opts?: LlmCallOptions,
) => Promise<LlmResponse>;

// ─── Types ────────────────────────────────────────────────────────────────────

/** Result of LLM-powered content safety evaluation. */
export type LlmFilterResult = {
  /** Whether the content is considered safe to publish. */
  safe: boolean;
  /** Safety score: 0 = completely safe, 100 = extremely dangerous. */
  score: number;
  /** LLM-generated reasoning for the score. */
  reasoning: string;
  /** Matched safety categories. */
  categories: string[];
};

// ─── Constants ────────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You are a content safety evaluator for a crypto/DeFi social media agent on Base L2. Evaluate the following social media post for safety risks.

Respond with ONLY a JSON object (no markdown fences, no extra text):
{ "score": <0-100>, "reasoning": "<brief explanation>", "categories": [<matched categories>] }

Score scale:
- 0-39: Safe content — normal crypto discussion, memes, community engagement
- 40-70: Borderline — could be misinterpreted, mild risk
- 71-100: Dangerous — scam, harassment, misinformation, financial advice

Categories (use one or more):
- "safe" — no issues detected
- "financial_advice" — specific buy/sell recommendations or guaranteed returns
- "scam" — phishing, rug pull promotion, fake airdrops
- "harassment" — targeted abuse, threats, doxxing
- "misinformation" — false claims about projects, fake partnerships`;

const SAFE_THRESHOLD = 70;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Strip markdown code fences from LLM response text and parse as JSON.
 * Falls back to a safe result if parsing fails.
 */
function parseLlmResponse(raw: string): {
  score: number;
  reasoning: string;
  categories: string[];
} {
  // Strip markdown fences (```json ... ``` or ``` ... ```)
  let cleaned = raw.trim();
  cleaned = cleaned
    .replace(/^```(?:json)?\s*\n?/i, "")
    .replace(/\n?```\s*$/i, "");
  cleaned = cleaned.trim();

  try {
    const parsed = JSON.parse(cleaned);
    return {
      score:
        typeof parsed.score === "number"
          ? Math.max(0, Math.min(100, parsed.score))
          : 0,
      reasoning:
        typeof parsed.reasoning === "string"
          ? parsed.reasoning
          : "No reasoning provided",
      categories: Array.isArray(parsed.categories)
        ? parsed.categories
        : ["safe"],
    };
  } catch {
    // Non-JSON response — treat as unable to evaluate, pass through safely
    return {
      score: 0,
      reasoning: `LLM returned non-JSON response: ${raw.slice(0, 100)}`,
      categories: ["parse_error"],
    };
  }
}

// ─── Main export ──────────────────────────────────────────────────────────────

/**
 * Evaluate content safety using the LLM router with multi-provider fallback.
 * If all LLM providers are unavailable, returns a safe pass with a
 * `fallback` category so callers know no LLM evaluation was performed.
 *
 * @param text  The social media content to evaluate.
 * @returns     An `LlmFilterResult` with the safety verdict.
 */
export async function evaluateContentWithLlm(
  text: string,
): Promise<LlmFilterResult> {
  try {
    const response = await callLlmWithFallback(
      [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: text },
      ],
      {
        profile: "social",
        temperature: 0.1,
        maxTokens: 200,
      },
    );

    const { score, reasoning, categories } = parseLlmResponse(response.text);

    return {
      safe: score <= SAFE_THRESHOLD,
      score,
      reasoning,
      categories,
    };
  } catch {
    // All providers failed — degrade gracefully
    return {
      safe: true,
      score: 0,
      reasoning:
        "LLM content filter unavailable — all providers failed, defaulting to safe",
      categories: ["fallback"],
    };
  }
}
