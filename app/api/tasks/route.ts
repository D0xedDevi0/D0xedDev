import { type NextRequest, NextResponse } from "next/server";
import { proxyX402Get } from "@/app/api/lib/x402-proxy";

// GET /api/tasks — 0.02 USDC premium endpoint (paginated task list with filters)
export async function GET(req: NextRequest) {
  return proxyX402Get("/api/tasks", req);
}

// POST /api/tasks — free task submission
export async function POST(req: NextRequest) {
  const apiBase =
    process.env.NEXT_PUBLIC_X402_SERVER_URL || "https://api.d0xeddev.com";
  try {
    const body = await req.json();
    const res = await fetch(`${apiBase}/api/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json(
      { status: "error", message: "Could not reach x402 server." },
      { status: 503 },
    );
  }
}
