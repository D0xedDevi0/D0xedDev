import { getX402ApiBase } from "@/app/api/lib/x402-upstream";
import { NextResponse } from "next/server";

// Proxy to the x402 server's free governance stats endpoint.
// Returns aggregate DAO + staking stats; falls back to stub when not deployed.
export async function GET() {
  const apiBase = getX402ApiBase();
  try {
    const res = await fetch(`${apiBase}/api/governance/stats`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) {
      return NextResponse.json(
        { deployed: false, staking: {}, governance: {} },
        { status: 502 },
      );
    }
    const data = await res.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ deployed: false, staking: {}, governance: {} });
  }
}
