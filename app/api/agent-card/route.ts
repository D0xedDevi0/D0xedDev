import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { resolve } from "path";

const CARD_PATH = resolve(process.cwd(), ".openclaw/agent-card.json");

// GET /api/agent-card — serve the D0xed Dev OpenClaw agent card
export async function GET() {
  try {
    const raw = await readFile(CARD_PATH, "utf-8");
    const card = JSON.parse(raw);

    // Enrich with a fetched_at timestamp
    card.live = { fetched_at: new Date().toISOString() };

    return NextResponse.json(card, {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "X-Agent-Protocol": "openclaw-v1",
        "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      },
    });
  } catch {
    return NextResponse.json(
      { status: "error", message: "Failed to load agent card." },
      { status: 500 },
    );
  }
}
