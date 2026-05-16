import { NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ topic: string }>;
}

const API_BASE =
  process.env.NEXT_PUBLIC_X402_SERVER_URL || "https://api.d0xeddev.com";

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
