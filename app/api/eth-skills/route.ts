import { NextResponse } from "next/server";

const API_BASE =
  process.env.NEXT_PUBLIC_X402_SERVER_URL || "https://api.d0xeddev.com";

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
