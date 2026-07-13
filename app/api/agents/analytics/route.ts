import { type NextRequest } from "next/server";
import { proxyX402Get } from "@/app/api/lib/x402-proxy";

// GET /api/agents/analytics — 0.05 USDC premium endpoint
export async function GET(req: NextRequest) {
  return proxyX402Get("/api/agents/analytics", req);
}
