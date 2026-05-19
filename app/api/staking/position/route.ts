import { getX402ApiBase } from "@/app/api/lib/x402-upstream";
import { NextRequest, NextResponse } from "next/server";

// Proxy to the x402 server's free staking position endpoint.
// Forwards the ?wallet= query parameter to the backend.
export async function GET(req: NextRequest) {
  const wallet = req.nextUrl.searchParams.get("wallet");
  if (!wallet || !/^0x[0-9a-fA-F]{40}$/.test(wallet)) {
    return NextResponse.json(
      { error: "Invalid or missing wallet address." },
      { status: 400 },
    );
  }

  const apiBase = getX402ApiBase();
  try {
    const res = await fetch(
      `${apiBase}/api/staking/position?wallet=${wallet}`,
      {
        next: { revalidate: 30 },
      },
    );
    if (!res.ok) {
      return NextResponse.json(
        { error: "Failed to fetch staking position." },
        { status: 502 },
      );
    }
    const data = await res.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch staking position." },
      { status: 500 },
    );
  }
}
