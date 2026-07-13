import { type NextRequest } from "next/server";
import { proxyX402Get } from "@/app/api/lib/x402-proxy";

// GET /api/social/analytics — 0.02 USDC premium endpoint
export async function GET(req: NextRequest) {
  return proxyX402Get("/api/social/analytics", req);
}
