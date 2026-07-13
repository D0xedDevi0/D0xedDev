import { type NextRequest } from "next/server";
import { proxyX402Get } from "@/app/api/lib/x402-proxy";

// GET /api/agents/directory/premium — 0.03 USDC premium endpoint
export async function GET(req: NextRequest) {
  return proxyX402Get("/api/agents/directory/premium", req);
}
