import { type NextRequest } from "next/server";
import { proxyX402Post } from "@/app/api/lib/x402-proxy";

// POST /api/scam-score — 0.01 USDC premium endpoint
// Proxies to the Express server which calls the ML inference server.
export async function POST(req: NextRequest) {
  return proxyX402Post("/api/scam-score", req);
}
