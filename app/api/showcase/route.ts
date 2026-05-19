import { getX402ApiBase } from "@/app/api/lib/x402-upstream";
import { NextResponse } from "next/server";

const API_BASE = getX402ApiBase();

// GET /api/showcase — Free proxy to the Express showcase endpoint.
// Returns community-built D0xedDev fork projects with revenue stats.
export async function GET() {
  try {
    const res = await fetch(`${API_BASE}/api/showcase`, {
      next: { revalidate: 300 },
    });
    const data = await res.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { projects: [], total: 0, error: "Showcase unavailable" },
      { status: 503 },
    );
  }
}
