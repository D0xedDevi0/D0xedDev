import { getX402ApiBase } from "@/app/api/lib/x402-upstream";
import { NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ topic: string }>;
}

const API_BASE = getX402ApiBase();

// GET /api/eth-skills/[topic] — Free proxy to topic detail endpoint.
export async function GET(_request: Request, context: RouteContext) {
  const { topic } = await context.params;
  try {
    const res = await fetch(
      `${API_BASE}/api/eth-skills/${encodeURIComponent(topic)}`,
      {
        next: { revalidate: 3600 },
      },
    );
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json(
      { status: "error", message: "Topic unavailable" },
      { status: 503 },
    );
  }
}
