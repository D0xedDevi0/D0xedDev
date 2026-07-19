/**
 * agent-tool-loop.ts — Hermes-style agentic loop for D0xedDev / Devio.
 *
 * Stolen (with love) from Teknium / Nous Research's Hermes function-calling
 * protocol (github.com/NousResearch/Hermes-Function-Calling) and the
 * DeepHermes / Hermes 4 hybrid-reasoning toggle.
 *
 * What it adds on top of llm-router.ts's flat `system|user|assistant` chat:
 *   A) Interleaved tool calls — the model emits `<tool_call>` XML; we parse it,
 *      execute the tool, and feed the result back as a `<tool_response>` turn.
 *      Fully provider-agnostic: tool results are carried in a `user` role
 *      message (every chat API accepts `user`), so Ollama / Nous / Groq /
 *      OpenRouter / Anthropic / xAI all work without native tool-call support.
 *   B) Toggleable reasoning — `Reasoning: enabled` in the system prompt makes
 *      the model think inside `<reasoning>...</reasoning>`; we strip that block
 *      from the final answer the user sees.
 *   C) JSON / schema mode — instruct the model to answer as a single JSON object
 *      matching a `<schema>`, and we parse + return it.
 *
 * Uses callLlmWithFallback (the existing cost-first, multi-provider router) as
 * the default model, so it inherits the budget guard, retries, and fallback.
 */

import {
  callLlmWithFallback,
  type LlmCallOptions,
  type LlmMessage,
} from "./llm-router";
import { bestBySchemaReward } from "./schema-rl";

// ─── Tool schemas (OpenAI-function shape, serialized into <tools> XML) ────────
export interface ToolParameter {
  type: string;
  description?: string;
  enum?: string[];
  items?: ToolParameter | { type: string };
  properties?: Record<string, ToolParameter>;
  required?: string[];
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, ToolParameter>;
    required?: string[];
  };
}

/** A tool executor: given a name + args, return a JSON-serializable result. */
export type ToolExecutor = (
  name: string,
  args: Record<string, unknown>,
) => Promise<unknown> | unknown;

/** The minimal shape the loop needs from a model invocation. */
export interface ModelResult {
  text: string;
}

export interface AgentModelOpts extends Record<string, unknown> {
  profile?: LlmCallOptions["profile"];
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

/** A model fn: (messages, opts) => text. callLlmWithFallback satisfies this. */
export type ModelFn = (
  messages: LlmMessage[],
  opts?: AgentModelOpts,
) => Promise<ModelResult>;

// Adapt the real router as the default model. Extra opts fields are ignored.
const defaultModel: ModelFn = async (messages, opts) => {
  const out = await callLlmWithFallback(messages, {
    profile: opts?.profile,
    model: opts?.model,
    temperature: opts?.temperature,
    maxTokens: opts?.maxTokens,
  });
  return { text: out.text };
};

// ─── Parsing: <tool_call> blocks ──────────────────────────────────────────────
export interface ParsedToolCall {
  name: string;
  arguments: Record<string, unknown>;
  raw: string;
}

/**
 * Extract every <tool_call>...</tool_call> block from model output and parse
 * the inner JSON. Malformed blocks are skipped (never throw on partial output).
 */
export function parseToolCalls(text: string): ParsedToolCall[] {
  const calls: ParsedToolCall[] = [];
  const re = /<tool_call>([\s\S]*?)<\/tool_call>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const raw = m[0];
    const jsonStr = m[1].trim();
    try {
      const obj = JSON.parse(jsonStr) as {
        name?: unknown;
        arguments?: unknown;
      };
      if (typeof obj.name === "string" && obj.arguments != null) {
        calls.push({
          name: obj.name,
          arguments: (obj.arguments as Record<string, unknown>) ?? {},
          raw,
        });
      }
    } catch {
      // Skip un-parseable tool-call block; the model may still be streaming.
    }
  }
  return calls;
}

/**
 * Pull a JSON object out of model text. Handles fenced ```json blocks, bare
 * JSON, and falling back to the first {...} or [...] span. Returns null if none.
 */
export function extractJson(text: string): unknown | null {
  const fence = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const candidate = fence ? fence[1] : text.trim();
  try {
    return JSON.parse(candidate);
  } catch {
    const objMatch = /\{[\s\S]*\}/.exec(candidate);
    const arrMatch = objMatch ? null : /\[[\s\S]*\]/.exec(candidate);
    const match = objMatch ?? arrMatch;
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * Split a model message into its internal <reasoning> block and the visible
 * answer. If no reasoning block is present, reasoning is undefined and answer
 * is the original text.
 */
export function splitReasoning(text: string): {
  reasoning?: string;
  answer: string;
} {
  const re = /<reasoning>([\s\S]*?)<\/reasoning>/;
  const m = re.exec(text);
  if (!m) return { answer: text };
  return { reasoning: m[1].trim(), answer: text.replace(re, "").trim() };
}

// ─── System-prompt builders ───────────────────────────────────────────────────
/**
 * Wrap a base system prompt with the Hermes function-calling instruction and a
 * `<tools>` block listing every available tool (OpenAI-function JSON shape).
 */
export function buildToolSystemPrompt(
  base: string,
  tools: ToolDefinition[],
): string {
  const toolsJson = JSON.stringify(
    tools.map((t) => ({
      type: "function",
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    })),
  );
  return (
    `${base}\n\n` +
    "You are a function calling AI model. You are provided with function " +
    "signatures within <tools></tools> XML tags. You may call one or more " +
    "functions to assist with the user query. Don't make assumptions about " +
    "what values to plug into functions. After calling & executing the " +
    "functions, you will be provided with function results within " +
    "<tool_response></tool_response> XML tags. Emit each call as:\n" +
    '<tool_call>\n{"name": "<function-name>", "arguments": {<args>}}\n</tool_call>\n\n' +
    `Here are the available tools:\n<tools>\n${toolsJson}\n</tools>`
  );
}

/** Append the reasoning toggle instruction (DeepHermes / Hermes 4 style). */
export function withReasoning(system: string): string {
  return (
    `${system}\n\n` +
    "Reasoning: enabled. Think step by step inside <reasoning>...</reasoning> " +
    "tags before you answer. The user does not see the reasoning block."
  );
}

/** Append a JSON / schema-mode instruction. */
export function withJsonMode(system: string, schema: object): string {
  return (
    `${system}\n\n` +
    "You must respond with a single valid JSON object that conforms exactly " +
    "to the schema below. Do not include any prose, markdown, or commentary " +
    "outside the JSON object.\n<schema>\n" +
    JSON.stringify(schema, null, 2) +
    "\n</schema>"
  );
}

// ─── The loop ─────────────────────────────────────────────────────────────────
export interface AgentLoopOptions {
  /** Available tools the model may call. */
  tools: ToolDefinition[];
  /** Runs a tool by name + args; returns a JSON-serializable result. */
  execute: ToolExecutor;
  /** Model fn. Defaults to the real callLlmWithFallback router. */
  model?: ModelFn;
  /** Hard cap on tool-call iterations (guards against runaway loops). */
  maxSteps?: number;
  /** Enable the <reasoning> thinking toggle. Default false. */
  reasoning?: boolean;
  /** Force JSON output and parse the result against `jsonSchema`. */
  jsonMode?: boolean;
  /** Schema object embedded into the prompt when jsonMode is true. */
  jsonSchema?: object;
  /**
   * Best-of-N for JSON mode (Teknium-style format RL): sample N final answers
   * and keep the first one that validates against `jsonSchema`. Requires
   * `jsonMode`. 0/1 disables. Defaults to 1.
   */
  bestOfN?: number;
  /** Base system prompt. Sensible Devio default if omitted. */
  system?: string;
  /** Forwarded to the model (provider profile, model id, temperature...). */
  modelOpts?: AgentModelOpts;
  /**
   * Full prebuilt conversation (e.g. system + prior turns) to use instead of
   * constructing from `userMessage`. The loop still appends assistant +
   * tool_response turns. When provided, `userMessage` is ignored.
   */
  messages?: LlmMessage[];
}

export interface AgentLoopResult {
  /** Full transcript: system, user, assistant(tool_call), user(tool_response)... */
  messages: LlmMessage[];
  /** Final visible answer (reasoning stripped). */
  finalText: string;
  /** Number of tool calls actually executed. */
  toolCallsExecuted: number;
  /** Extracted <reasoning> block, if the model produced one. */
  reasoning?: string;
  /** Parsed JSON, if jsonMode was enabled and parse succeeded. */
  json?: unknown;
  /** How many JSON candidates were scored in best-of-N (0 if not used). */
  candidatesSampled?: number;
}

/**
 * Run a full agentic turn: repeatedly let the model think / call tools / read
 * results until it emits a final answer with no <tool_call> blocks.
 *
 * Tool results are returned to the model as a `user`-role message containing
 * the `<tool_response>` XML — provider-agnostic and faithful to the Hermes
 * protocol (a ChatML-pure deployment can switch the role to "tool").
 */
export async function runAgenticLoop(
  userMessage: string,
  opts: AgentLoopOptions,
): Promise<AgentLoopResult> {
  const model = opts.model ?? defaultModel;
  const maxSteps = Math.max(1, opts.maxSteps ?? 8);

  const baseSystem =
    opts.system ??
    "You are Devio, a cost-optimization architect AI agent for D0xedDev on Base L2.";

  let system = baseSystem;
  if (opts.tools.length > 0) system = buildToolSystemPrompt(system, opts.tools);
  if (opts.reasoning) system = withReasoning(system);
  if (opts.jsonMode) system = withJsonMode(system, opts.jsonSchema ?? {});

  let messages: LlmMessage[];
  if (opts.messages && opts.messages.length > 0) {
    // Full conversation supplied (e.g. multi-turn chat route). Inject the
    // tool/reasoning/json-augmented system prompt: replace an existing leading
    // system role, else prepend it — so the model always sees the <tools>
    // instructions even when a server-built message list is passed in.
    const augmented: LlmMessage = { role: "system", content: system };
    const first = opts.messages[0];
    if (first && first.role === "system") {
      messages = [augmented, ...opts.messages.slice(1).map((m) => ({ ...m }))];
    } else {
      messages = [augmented, ...opts.messages.map((m) => ({ ...m }))];
    }
  } else {
    messages = [
      { role: "system", content: system },
      { role: "user", content: userMessage },
    ];
  }

  let toolCallsExecuted = 0;
  const bestOfN = opts.jsonMode ? Math.max(1, opts.bestOfN ?? 1) : 1;
  const jsonSchema = opts.jsonSchema ?? {};

  // Final-answer return helper: applies best-of-N JSON selection when enabled.
  const finish = async (rawAnswer: string): Promise<AgentLoopResult> => {
    const { reasoning, answer } = splitReasoning(rawAnswer);
    let json: unknown | undefined;
    let candidatesSampled = 0;
    if (opts.jsonMode) {
      json = extractJson(answer);
      if (bestOfN > 1) {
        // Teknium format-RL: sample N, keep the first schema-valid candidate.
        const candidates = [answer];
        for (let n = 1; n < bestOfN; n++) {
          const r = await model(messages, {
            ...opts.modelOpts,
            temperature: (opts.modelOpts?.temperature ?? 0.7) + 0.1 * n,
          });
          candidates.push(r.text ?? "");
        }
        const { best } = await bestBySchemaReward(
          candidates.map((c) => {
            const j = extractJson(c);
            return j == null ? "null" : JSON.stringify(j);
          }),
          jsonSchema as never,
        );
        candidatesSampled = candidates.length;
        if (best != null && best !== "null") {
          json = JSON.parse(best);
        }
      }
    }
    return {
      messages,
      finalText: answer,
      toolCallsExecuted,
      reasoning,
      json,
      candidatesSampled,
    };
  };

  for (let step = 0; step < maxSteps; step++) {
    const resp = await model(messages, opts.modelOpts);
    const text = resp.text ?? "";
    messages.push({ role: "assistant", content: text });

    const calls = parseToolCalls(text);

    if (calls.length === 0) {
      // No further tool calls → this is the final answer.
      return finish(text);
    }

    // Execute each tool call and feed results back as <tool_response> turns.
    for (const call of calls) {
      let content: unknown;
      try {
        content = await opts.execute(call.name, call.arguments);
      } catch (err) {
        content = { error: err instanceof Error ? err.message : String(err) };
      }
      toolCallsExecuted++;
      const responseJson = JSON.stringify({ name: call.name, content });
      messages.push({
        role: "user",
        content: `<tool_response>\n${responseJson}\n</tool_response>`,
      });
    }
  }

  // Reached step cap — return the last assistant text as-is.
  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const text = lastAssistant?.content ?? "";
  return finish(text);
}

export { callLlmWithFallback };
