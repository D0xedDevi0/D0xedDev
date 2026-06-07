import { NextResponse } from "next/server";
import { callLlmWithFallback } from "../../../lib/llm-router";
import { buildDevioChatRequest } from "./chat-guard";

// ── Basic in-memory IP rate limit (first-layer abuse/cost guard) ──────────────
const WINDOW_MS = 60_000;
const RATE_LIMIT_RAW = Number(process.env.DEVIO_CHAT_RATE_LIMIT);
// Guard against NaN/empty/non-positive env values, which would otherwise make
// the limit NaN and silently disable rate limiting.
const MAX_PER_WINDOW =
  Number.isFinite(RATE_LIMIT_RAW) && RATE_LIMIT_RAW > 0
    ? Math.floor(RATE_LIMIT_RAW)
    : 10;
const hits = new Map<string, { count: number; resetAt: number }>();

function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") ?? "unknown";
}

function rateLimited(ip: string): boolean {
  const now = Date.now();
  // Opportunistic cleanup so the map can't grow unbounded.
  if (hits.size > 10_000) {
    hits.forEach((entry, key) => {
      if (now > entry.resetAt) hits.delete(key);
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
    return NextResponse.json(
      { error: "chat is disabled right now", degraded: true },
      { status: 503 },
    );
  }

  if (rateLimited(clientIp(req))) {
    return NextResponse.json(
      { error: "easy fam — slow down a sec and try again 🟦", degraded: true },
      { status: 429 },
    );
  }

  const body = await req.json().catch(() => ({}));
  const built = buildDevioChatRequest(body);
  if (!built.ok) {
    return NextResponse.json({ error: built.error }, { status: 400 });
  }

  try {
    const result = await callLlmWithFallback(built.messages, built.options);
    return NextResponse.json({ text: result.text, provider: result.provider });
  } catch {
    // No provider key configured / all providers failed → degrade gracefully.
    return NextResponse.json({
      text: "Devio's brain is warming up — no model is wired up right now. Try again soon. 🟦",
      degraded: true,
    });
  }
}
