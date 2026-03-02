import { type NextRequest } from "next/server";
import { proxyX402Get } from "@/app/api/lib/x402-proxy";

// GET /api/trading/signals — 0.01 USDC premium endpoint
export async function GET(req: NextRequest) {
  return proxyX402Get("/api/trading/signals", req);
}
