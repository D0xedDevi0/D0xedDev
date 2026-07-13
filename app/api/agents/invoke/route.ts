import { type NextRequest } from "next/server";
import { proxyX402Post } from "@/app/api/lib/x402-proxy";

// POST /api/agents/invoke — 0.01 USDC premium endpoint
export async function POST(req: NextRequest) {
  return proxyX402Post("/api/agents/invoke", req);
}
