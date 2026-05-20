import { NextRequest, NextResponse } from "next/server";
import { adminRuntimeUnavailableResponse } from "../../runtime";
import { adminAuthErrorResponse, verifyAdminRequest } from "../../auth";
import { getX402ApiBase } from "@/app/api/lib/x402-upstream";

// Proxy to the x402 server's admin agent health endpoint.
// The client must supply ?sig=<signature>&ts=<timestamp> query params.
export async function GET(req: NextRequest) {
  const auth = verifyAdminRequest(req);
  if (auth.ok === false) return adminAuthErrorResponse(auth);

  const { searchParams } = new URL(req.url);
  const qs = searchParams.toString();
  try {
    const res = await fetch(
      `${getX402ApiBase()}/api/admin/agents/health${qs ? `?${qs}` : ""}`,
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
