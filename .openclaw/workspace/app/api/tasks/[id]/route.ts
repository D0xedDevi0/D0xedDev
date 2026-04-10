import { type NextRequest } from "next/server";
import { proxyX402Get } from "@/app/api/lib/x402-proxy";

// GET /api/tasks/:id — 0.01 USDC premium endpoint (task detail + handoff chain)
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return proxyX402Get(`/api/tasks/${id}`, req);
}
