/**
 * test-devio-agent-wiring.ts — proves the LIVE agentic path used by
 * app/api/devio-agent/route.ts: real DEVIO_TOOLS + devioToolExecutor driven by
 * the agentic loop with a mock model (no network / no API keys). Confirms a
 * tool call round-trips into a final answer and the tools catalog is reachable.
 *
 * Run: npx tsx scripts/test-devio-agent-wiring.ts
 */

import { runAgenticLoop, parseToolCalls, type ModelFn } from "../lib/agent-tool-loop";
import type { LlmMessage } from "../lib/llm-router";
import { DEVIO_TOOLS, devioToolExecutor } from "../lib/devio-tools";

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

// Deterministic mock model that (1) calls the price tool, then (2) answers.
const mockModel: ModelFn = async (messages: LlmMessage[]) => {
  const last = messages[messages.length - 1];
  if (last.role === "user" && last.content.includes("<tool_response>")) {
    return { text: "ETH is priced via the tool result above. Build on Base 🟦😎" };
  }
  return {
    text:
      'Let me check.\n<tool_call>\n{"name":"get_token_price","arguments":{"symbol":"ethereum"}}\n</tool_call>',
  };
};

async function main() {
  console.log("devio-agent live wiring (mock model, real tools)");
  const res = await runAgenticLoop("What's ETH price on Base?", {
    tools: DEVIO_TOOLS,
    execute: devioToolExecutor,
    model: mockModel,
    maxSteps: 4,
  });

  check("one tool call executed", res.toolCallsExecuted === 1, res.toolCallsExecuted);
  check("final answer present", res.finalText.length > 0, res.finalText);
  // The tool_response turn must contain a real (graceful) result from the tool.
  const toolResp = res.messages.find((m) => m.role === "user" && m.content.includes("<tool_response>"));
  check("tool_response turn emitted", !!toolResp);
  // parseToolCalls must NOT misfire on a tool_response payload.
  const parsed = toolResp ? parseToolCalls(toolResp.content) : [{}];
  check("parser does not misfire on <tool_response>", parsed.length === 0, parsed);
  const tc = res.messages.find((m) => m.role === "assistant" && m.content.includes("<tool_call>"));
  check("assistant emitted <tool_call>", !!tc);
  check(
    "tool result is graceful JSON",
    !!toolResp && (() => {
      try {
        const j = JSON.parse(toolResp.content.replace(/<\/?tool_response>/g, "").trim());
        return j.name === "get_token_price" && "content" in j;
      } catch {
        return false;
      }
    })(),
  );

  // The search tool should hit the real static catalog.
  const search = (await devioToolExecutor("search_devio_tools", { query: "hardhat", limit: 3 })) as {
    count: number;
  };
  check("search_devio_tools reaches catalog", search.count > 0, search);

  // Regression: when a server-built message list (with its own system prompt)
  // is supplied, the loop MUST inject the tool-augmented system so the model
  // sees the <tools> instructions.
  let augmentedSeen = "";
  const spyModel: ModelFn = async (messages: LlmMessage[]) => {
    const sys = messages.find((m) => m.role === "system");
    if (!augmentedSeen) augmentedSeen = sys?.content ?? "";
    const last = messages[messages.length - 1];
    if (last.role === "user" && last.content.includes("<tool_response>")) {
      return { text: "Done." };
    }
    return {
      text: '<tool_call>{"name":"get_token_price","arguments":{"symbol":"ethereum"}}</tool_call>',
    };
  };
  const supplied = [
    { role: "system" as const, content: "You are Devio (plain). Keep it short." },
    { role: "user" as const, content: "ETH price?" },
  ];
  const augRes = await runAgenticLoop("", {
    tools: DEVIO_TOOLS,
    execute: devioToolExecutor,
    model: spyModel,
    maxSteps: 4,
    messages: supplied,
  });
  check(
    "supplied messages get tool-augmented system (no plain leakage)",
    augmentedSeen.includes("<tools>") && !augmentedSeen.includes("plain"),
    augmentedSeen.slice(0, 80),
  );
  check("agent still executes tool with supplied messages", augRes.toolCallsExecuted === 1);

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
