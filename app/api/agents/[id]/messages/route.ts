import { getX402ApiBase } from "@/app/api/lib/x402-upstream";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const API_BASE = getX402ApiBase();

// GET /api/agents/[id]/messages — inbox proxy (forwards wallet-sig query params)
export async function GET(req: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const { searchParams } = req.nextUrl;
  const qs = searchParams.toString();
  try {
    const res = await fetch(
      `${API_BASE}/api/agents/${id}/messages${qs ? `?${qs}` : ""}`,
    );
    const data = await res.json();
    return NextResponse.json(data, { status: res.ok ? 200 : res.status });
  } catch {
    return NextResponse.json(
      { status: "error", message: "Could not reach x402 server." },
      { status: 503 },
    );
  }
}

// POST /api/agents/[id]/messages — send message proxy
export async function POST(req: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  try {
    const body = await req.json();
    const res = await fetch(`${API_BASE}/api/agents/${id}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.ok ? 201 : res.status });
  } catch {
    return NextResponse.json(
      { status: "error", message: "Could not reach x402 server." },
      { status: 503 },
    );
  }
}
