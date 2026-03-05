import { type NextRequest } from "next/server";
import { proxyX402Get } from "@/app/api/lib/x402-proxy";

// GET /api/agent-intel — 0.05 USDC premium endpoint
// Proxies to the Express server for top agent rankings, market sentiment,
// 24h volume data, and the full scam detection status report.
export async function GET(req: NextRequest) {
  return proxyX402Get("/api/agent-intel", req);
}
