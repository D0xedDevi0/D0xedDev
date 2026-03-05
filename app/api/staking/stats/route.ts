import { NextResponse } from "next/server";

// Proxy to the x402 server's free staking stats endpoint.
export async function GET() {
  const apiBase =
    process.env.NEXT_PUBLIC_X402_SERVER_URL || "https://api.d0xeddev.com";
  try {
    const res = await fetch(`${apiBase}/api/staking/stats`, {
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
