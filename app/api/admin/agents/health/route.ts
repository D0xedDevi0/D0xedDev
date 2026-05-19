import { NextRequest, NextResponse } from "next/server";
import { adminRuntimeUnavailableResponse } from "../../runtime";

const apiBase = () =>
  process.env.X402_SERVER_URL ||
  process.env.NEXT_PUBLIC_X402_SERVER_URL ||
  "https://api.d0xeddev.com";

// Proxy to the x402 server's admin agent health endpoint.
// The client must supply ?sig=<signature>&ts=<timestamp> query params.
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const qs = searchParams.toString();
  try {
    const res = await fetch(
      `${apiBase()}/api/admin/agents/health${qs ? `?${qs}` : ""}`,
      {
        cache: "no-store",
      },
    );
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch {
    return adminRuntimeUnavailableResponse();
  }
}
