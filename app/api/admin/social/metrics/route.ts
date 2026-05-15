import { NextRequest, NextResponse } from "next/server";

const apiBase = () =>
  process.env.NEXT_PUBLIC_X402_SERVER_URL || "https://api.d0xeddev.com";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const qs = searchParams.toString();

  try {
    const res = await fetch(
      `${apiBase()}/api/admin/social/metrics${qs ? `?${qs}` : ""}`,
      { cache: "no-store" },
    );
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json(
      { status: "error", message: "Could not reach x402 server." },
      { status: 503 },
    );
  }
}
