import { NextResponse } from "next/server";
import { callLlmWithFallback } from "../../../lib/llm-router";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));

  const messages = body?.messages;
  if (!Array.isArray(messages) || messages.length === 0) {
    return NextResponse.json({ error: "messages[] required" }, { status: 400 });
  }

  const result = await callLlmWithFallback(messages, {
    model: body?.model,
    temperature: body?.temperature,
    maxTokens: body?.maxTokens,
    timeoutMs: body?.timeoutMs,
  });

  return NextResponse.json({
    provider: result.provider,
    model: result.model,
    text: result.text,
  });
}
