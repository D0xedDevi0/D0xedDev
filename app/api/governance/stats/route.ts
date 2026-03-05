import { NextResponse } from "next/server";

// Proxy to the x402 server's free governance stats endpoint.
// Returns aggregate DAO + staking stats; falls back to stub when not deployed.
export async function GET() {
  const apiBase =
    process.env.NEXT_PUBLIC_X402_SERVER_URL || "https://api.d0xeddev.com";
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
