import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const API_BASE =
  process.env.NEXT_PUBLIC_X402_SERVER_URL || "https://api.d0xeddev.com";

// GET /api/agents/[id]/messages/count — free public message count proxy
export async function GET(_req: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  try {
    const res = await fetch(`${API_BASE}/api/agents/${id}/messages/count`);
    const data = await res.json();
    return NextResponse.json(data, { status: res.ok ? 200 : res.status });
  } catch {
    return NextResponse.json(
      { status: "error", message: "Could not reach x402 server." },
      { status: 503 },
    );
  }
}
