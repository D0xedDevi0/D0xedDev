import { getX402ApiBase } from "@/app/api/lib/x402-upstream";
import { type NextRequest, NextResponse } from "next/server";
import { proxyX402Get } from "@/app/api/lib/x402-proxy";

// GET /api/tasks — 0.02 USDC premium endpoint (paginated task list with filters)
export async function GET(req: NextRequest) {
  return proxyX402Get("/api/tasks", req);
}

// POST /api/tasks — free task submission
export async function POST(req: NextRequest) {
  const apiBase = getX402ApiBase();
  const targetUrl = `${apiBase}/api/tasks`;
  try {
    const body = await req.json();
    const res = await fetch(targetUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const rawBody = await res.text();
    let data: unknown;
    try {
      data = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      data = {
        status: "error",
        message: rawBody || "Invalid upstream response",
      };
    }
    return NextResponse.json(data, { status: res.status });
  } catch (error) {
    console.error("POST /api/tasks proxy error:", { targetUrl, error });
    return NextResponse.json(
      { status: "error", message: "Failed to process task submission." },
      { status: 503 },
    );
  }
}
