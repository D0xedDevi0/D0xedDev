import { getX402ApiBase } from "@/app/api/lib/x402-upstream";
import { NextResponse } from "next/server";

// Proxy to the x402 server's free revenue endpoint.
// Returns wallet balance + recent USDC transfer history from Base Mainnet.
export async function GET() {
  const apiBase = getX402ApiBase();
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
