import { type NextRequest } from "next/server";
import { proxyX402Get } from "@/app/api/lib/x402-proxy";

// GET /api/hub-data — 0.01 USDC premium endpoint
// Proxies to the Express server which aggregates real-time hub data:
// active agent count, network status, and trending token signals.
export async function GET(req: NextRequest) {
  return proxyX402Get("/api/hub-data", req);
}
