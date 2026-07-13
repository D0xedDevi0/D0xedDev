import { type NextRequest } from "next/server";
import { proxyX402Get } from "@/app/api/lib/x402-proxy";

// GET /api/collaborations — 0.01 USDC premium endpoint
export async function GET(req: NextRequest) {
  return proxyX402Get("/api/collaborations", req);
}
