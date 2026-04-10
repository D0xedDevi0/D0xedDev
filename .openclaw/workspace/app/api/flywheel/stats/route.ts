import { NextResponse } from "next/server";

/**
 * GET /api/flywheel/stats
 *
 * Proxies to the x402 server's free flywheel stats endpoint.
 * Returns deflationary burn statistics or a "not deployed" stub.
 */
export async function GET() {
  const apiBase =
    process.env.NEXT_PUBLIC_X402_SERVER_URL || "https://api.d0xeddev.com";
  try {
    const res = await fetch(`${apiBase}/api/flywheel/stats`, {
      next: { revalidate: 30 },
    });
    if (!res.ok) {
      return NextResponse.json(
        { deployed: false, message: "Failed to fetch flywheel stats." },
        { status: 502 },
      );
    }
    const data = await res.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { deployed: false, message: "Could not reach x402 server." },
      { status: 503 },
    );
  }
}
