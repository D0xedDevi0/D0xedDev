import { getX402ApiBase } from "@/app/api/lib/x402-upstream";
import { NextResponse } from "next/server";

const API_BASE = getX402ApiBase();

// GET /api/eth-skills — Free proxy to the Express eth-skills catalog endpoint.
export async function GET() {
  try {
    const res = await fetch(`${API_BASE}/api/eth-skills`, {
      next: { revalidate: 3600 },
    });
    const data = await res.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { status: "error", message: "Eth-skills catalog unavailable" },
      { status: 503 },
    );
  }
}
