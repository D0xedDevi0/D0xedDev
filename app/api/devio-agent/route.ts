/**
 * app/api/devio-agent/route.ts — LIVE agentic Devio endpoint (Hermes-style).
 *
 * Reuses the SAME safety hardening as the plain chat route (buildDevioChatRequest
 * pins the persona + drops client system prompts + clamps size), then runs the
 * agentic loop with real Devio tools. Inherits the router's budget guard, multi-
 * provider fallback, and no-key degradation. Mirror of devio-chat's IP rate
 * limit + DEVIO_CHAT_ENABLED gate.
 */

import { NextResponse } from "next/server";
import { callLlmWithFallback } from "../../../lib/llm-router";
import { buildDevioChatRequest, DEVIO_CHAT_SYSTEM_PROMPT } from "../devio-chat/chat-guard";
import { DEVIO_CHAT_LIMITS } from "../devio-chat/chat-limits";
import { runAgenticLoop } from "../../../lib/agent-tool-loop";
import { DEVIO_TOOLS, devioToolExecutor } from "../../../lib/devio-tools";

const WINDOW_MS = 60_000;
const RATE_LIMIT_RAW = Number(process.env.DEVIO_CHAT_RATE_LIMIT);
const MAX_PER_WINDOW =
  Number.isFinite(RATE_LIMIT_RAW) && RATE_LIMIT_RAW > 0 ? Math.floor(RATE_LIMIT_RAW) : 10;
const hits = new Map<string, { count: number; resetAt: number }>();

function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") ?? "unknown";
}

function rateLimited(ip: string): boolean {
  const now = Date.now();
  if (hits.size > 10_000) {
    hits.forEach((e, k) => {
      if (now > e.resetAt) hits.delete(k);
    });
  }
  const entry = hits.get(ip);
  if (!entry || now > entry.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_PER_WINDOW;
}

export async function POST(req: Request) {
  if ((process.env.DEVIO_CHAT_ENABLED ?? "true").toLowerCase() === "false") {
    return NextResponse.json({ error: "agent is disabled right now", degraded: true }, { status: 503 });
  }
  if (rateLimited(clientIp(req))) {
    return NextResponse.json(
      { error: "easy fam — slow down a sec and try again 🟦", degraded: true },
      { status: 429 },
    );
  }

  const body = await req.json().catch(() => ({}));
  const built = buildDevioChatRequest(body);
  if (!built.ok) return NextResponse.json({ error: built.error }, { status: 400 });

  // Allow the client to opt into reasoning via a trusted, server-validated flag
  // (never trust model/role/system from the client — the guard already strips it).
  const reasoning = Boolean((body as { reasoning?: unknown }).reasoning) === true;

  try {
    const result = await runAgenticLoop("", {
      tools: DEVIO_TOOLS,
      execute: devioToolExecutor,
      reasoning,
      maxSteps: 6,
      system: DEVIO_CHAT_SYSTEM_PROMPT,
      messages: built.messages,
      modelOpts: {
        temperature: DEVIO_CHAT_LIMITS.temperature,
        maxTokens: DEVIO_CHAT_LIMITS.maxTokens,
        timeoutMs: DEVIO_CHAT_LIMITS.timeoutMs,
      },
    });
    return NextResponse.json({
      text: result.finalText,
      toolCallsExecuted: result.toolCallsExecuted,
      reasoning: result.reasoning,
      provider: "router",
    });
  } catch {
    // No provider key / all providers failed → graceful degrade (no tools).
    try {
      const fallback = await callLlmWithFallback(built.messages, {
        temperature: DEVIO_CHAT_LIMITS.temperature,
        maxTokens: DEVIO_CHAT_LIMITS.maxTokens,
        timeoutMs: DEVIO_CHAT_LIMITS.timeoutMs,
      });
      return NextResponse.json({
        text: fallback.text,
        toolCallsExecuted: 0,
        provider: fallback.provider,
        degraded: true,
      });
    } catch {
      return NextResponse.json({
        text: "Devio's agent brain is warming up — no model is wired up right now. Try again soon. 🟦",
        degraded: true,
      });
    }
  }
}
