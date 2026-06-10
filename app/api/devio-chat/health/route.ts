import { NextResponse } from "next/server";
import { buildChatHealth } from "./health-model";

// Always reflect the current runtime env (never cache at build time).
export const dynamic = "force-dynamic";

/**
 * GET /api/devio-chat/health — non-secret status of the Ask Devio chat:
 * whether it's enabled, whether a usable provider is wired in THIS runtime, the
 * provider order, and the rate limit. Emits only booleans/counts/config.
 */
export async function GET() {
  return NextResponse.json(buildChatHealth(process.env));
}
