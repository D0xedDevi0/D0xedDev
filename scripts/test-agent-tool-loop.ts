/**
 * test-agent-tool-loop.ts — verifies the Hermes-style agentic loop from
 * lib/agent-tool-loop.ts WITHOUT hitting any network / API. Uses a mock model
 * fn so it runs anywhere (CI, local, this box).
 *
 * Run: npx tsx scripts/test-agent-tool-loop.ts
 */

import {
  parseToolCalls,
  extractJson,
  splitReasoning,
  buildToolSystemPrompt,
  runAgenticLoop,
  type ModelFn,
  type ToolDefinition,
} from "../lib/agent-tool-loop";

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

// ─── Unit: parseToolCalls ─────────────────────────────────────────────────────
console.log("parseToolCalls");
{
  const text = `Sure, fetching it now.
<tool_call>
{"name": "get_token_price", "arguments": {"symbol": "ETH"}}
</tool_call>`;
  const calls = parseToolCalls(text);
  check("extracts one call", calls.length === 1);
  check("name parsed", calls[0]?.name === "get_token_price");
  check("args parsed", (calls[0]?.arguments as any)?.symbol === "ETH");

  const none = parseToolCalls("just talking, no tools");
  check("no calls when none present", none.length === 0);

  const partial = parseToolCalls("<tool_call>\n{not json");
  check("malformed block skipped, no throw", partial.length === 0);

  const two = parseToolCalls(
    '<tool_call>{"name":"a","arguments":{}}</tool_call>\n' +
      '<tool_call>{"name":"b","arguments":{"x":1}}</tool_call>',
  );
  check("two calls extracted", two.length === 2);
}

// ─── Unit: extractJson ────────────────────────────────────────────────────────
console.log("extractJson");
{
  check("fenced json", JSON.stringify(extractJson("```json\n{\"a\":1}\n```")) === '{"a":1}');
  check("bare json", (extractJson('{"b":2}') as any)?.b === 2);
  check("json with prose", (extractJson("here: {\"c\":3} done") as any)?.c === 3);
  check("array", Array.isArray(extractJson("[1,2,3]")) && (extractJson("[1,2,3]") as any).length === 3);
  check("none returns null", extractJson("no json here") === null);
}

// ─── Unit: splitReasoning ─────────────────────────────────────────────────────
console.log("splitReasoning");
{
  const { reasoning, answer } = splitReasoning(
    "<reasoning>I think ETH is up.</reasoning>\nThe price is rising.",
  );
  check("reasoning captured", reasoning === "I think ETH is up.");
  check("answer stripped", answer === "The price is rising.");

  const noR = splitReasoning("plain answer");
  check("no reasoning block → answer intact", noR.answer === "plain answer" && noR.reasoning === undefined);
}

// ─── Unit: buildToolSystemPrompt ──────────────────────────────────────────────
console.log("buildToolSystemPrompt");
{
  const tools: ToolDefinition[] = [
    {
      name: "get_token_price",
      description: "Get price",
      parameters: { type: "object", properties: { symbol: { type: "string" } }, required: ["symbol"] },
    },
  ];
  const sp = buildToolSystemPrompt("You are Devio.", tools);
  check("includes tool name", sp.includes("get_token_price"));
  check("includes <tools> block", sp.includes("<tools>") && sp.includes("</tools>"));
  check("includes <tool_call> instruction", sp.includes("<tool_call>"));
}

// ─── Integration: runAgenticLoop with a mock model ─────────────────────────────
console.log("runAgenticLoop (mock model)");

async function runIntegration() {
  const TOOLS: ToolDefinition[] = [
    {
      name: "get_token_price",
      description: "Get the USD price of a Base token by symbol.",
      parameters: {
        type: "object",
        properties: { symbol: { type: "string", description: "Token symbol" } },
        required: ["symbol"],
      },
    },
  ];

  // Mock model: call the tool once, then give a final answer (optionally w/ reasoning).
  const mockModel = (opts?: { reasoning?: boolean; json?: boolean }): ModelFn => {
    let step = 0;
    return async (messages) => {
      step++;
      const lastUser =
        [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
      if (step === 1 || !lastUser.includes("<tool_response>")) {
        return {
          text:
            '<tool_call>\n{"name": "get_token_price", "arguments": {"symbol": "ETH"}}\n</tool_call>',
        };
      }
      if (opts?.json) {
        return { text: '```json\n{"symbol":"ETH","price":3420.5}\n```' };
      }
      const rt = opts?.reasoning
        ? "<reasoning>ETH tool returned a price, so I can answer.</reasoning>\n"
        : "";
      return { text: `${rt}ETH is trading at $3420.50.` };
    };
  };

  const executor = async (name: string, args: Record<string, unknown>) => {
    if (name === "get_token_price") return { symbol: args.symbol, price: 3420.5 };
    throw new Error(`unknown tool ${name}`);
  };

  const res = await runAgenticLoop("What's ETH price?", {
    tools: TOOLS,
    execute: executor,
    model: mockModel(),
    maxSteps: 5,
  });
  check("executed one tool call", res.toolCallsExecuted === 1);
  check("final answer present", res.finalText.includes("$3420.50"));
  check(
    "transcript has tool_response turn",
    res.messages.some((m) => m.content.includes("<tool_response>")),
  );

  const resR = await runAgenticLoop("What's ETH price?", {
    tools: TOOLS,
    execute: executor,
    model: mockModel({ reasoning: true }),
    maxSteps: 5,
    reasoning: true,
  });
  check(
    "reasoning captured",
    !!resR.reasoning && resR.reasoning.includes("ETH tool returned"),
  );
  check("reasoning stripped from answer", !resR.finalText.includes("<reasoning>"));

  const resJ = await runAgenticLoop("Return ETH price as JSON", {
    tools: TOOLS,
    execute: executor,
    model: mockModel({ json: true }),
    maxSteps: 5,
    jsonMode: true,
    jsonSchema: {
      type: "object",
      properties: { symbol: { type: "string" }, price: { type: "number" } },
    },
  });
  check("json parsed", resJ.json != null && (resJ.json as any).price === 3420.5);

  // bestOfN: first candidate is schema-INVALID, later ones valid → loop must
  // keep the valid one.
  const flakyJsonModel: ModelFn = (() => {
    let n = 0;
    return async () => {
      n++;
      if (n === 1) return { text: '```json\n{"price":"not-a-number"}\n```' };
      return { text: '```json\n{"symbol":"ETH","price":3420.5}\n```' };
    };
  })();
  const resN = await runAgenticLoop("Return ETH price as JSON", {
    tools: TOOLS,
    execute: executor,
    model: flakyJsonModel,
    maxSteps: 5,
    jsonMode: true,
    bestOfN: 3,
    jsonSchema: {
      type: "object",
      properties: { symbol: { type: "string" }, price: { type: "number" } },
    },
  });
  check("bestOfN samples ≥2 candidates", (resN.candidatesSampled ?? 0) >= 2);
  check(
    "bestOfN keeps schema-valid candidate",
    (resN.json as any)?.price === 3420.5 && typeof (resN.json as any).price === "number",
  );
}

// ─── Result ────────────────────────────────────────────────────────────────────
runIntegration()
  .then(() => {
    console.log(`\n${passed} passed, ${failed} failed`);
    if (failed > 0) process.exit(1);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
