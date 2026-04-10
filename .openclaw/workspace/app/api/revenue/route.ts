import { NextResponse } from "next/server";

// Proxy to the x402 server's free revenue endpoint.
// Returns wallet balance + recent USDC transfer history from Base Mainnet.
export async function GET() {
  const apiBase =
    process.env.NEXT_PUBLIC_X402_SERVER_URL || "https://api.d0xeddev.com";
  try {
    const res = await fetch(`${apiBase}/api/revenue`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) {
      return NextResponse.json(
        { status: "error", message: "Failed to fetch revenue data." },
        { status: 502 },
      );
    }
    const data = await res.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { status: "error", message: "Could not reach x402 server." },
      { status: 503 },
    );
  }
}
