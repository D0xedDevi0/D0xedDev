/**
 * app/api/mesh/route.ts
 * NEURAL_MESH API proxy — exposes the memory service to the D0xedDev frontend.
 * All write operations require the shared API secret (MESH_API_SECRET env var).
 */

import { NextRequest, NextResponse } from "next/server";
import {
  meshHealth,
  meshPublic,
  meshStats,
  meshRecall,
  meshAdd,
  meshDream,
} from "../../lib/neural-mesh-client";

const MESH_API_SECRET = process.env.MESH_API_SECRET || "";

function requireAuth(req: NextRequest): boolean {
  if (!MESH_API_SECRET) return true; // no secret configured = allow all (dev)
  const auth = req.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  return token === MESH_API_SECRET;
}

function json(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}

function error(msg: string, status = 500): NextResponse {
  return json({ ok: false, error: msg }, status);
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action") || "health";

  try {
    switch (action) {
      case "health":
        return json(await meshHealth());
      case "public": {
        const q = searchParams.get("q") || undefined;
        const limit = parseInt(searchParams.get("limit") || "10", 10);
        return json(await meshPublic(q, limit));
      }
      case "stats":
        return json(await meshStats());
      default:
        return error(`unknown action: ${action}`, 400);
    }
  } catch (e) {
    return error(e instanceof Error ? e.message : "mesh error");
  }
}

export async function POST(req: NextRequest) {
  if (!requireAuth(req)) {
    return error("unauthorized — provide Bearer token matching MESH_API_SECRET", 401);
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return error("JSON body required", 400);
  }

  const action = body.action as string;

  try {
    switch (action) {
      case "recall":
        return json(
          await meshRecall(
            body.query as string,
            (body.limit as number) || 5,
            (body.mode as string) || "hybrid",
          ),
        );
      case "add":
        return json(
          await meshAdd(body.content as string, {
            type: body.type as string | undefined,
            provenance: body.provenance as string | undefined,
            by: (body.by as string) || "d0xeddev-app",
            meta: body.meta as Record<string, unknown> | undefined,
          }),
        );
      case "dream":
        return json(
          await meshDream((body.muse as "template" | "llm" | false) || "template"),
        );
      case "health":
        return json(await meshHealth());
      case "stats":
        return json(await meshStats());
      default:
        return error(`unknown action: ${action}`, 400);
    }
  } catch (e) {
    return error(e instanceof Error ? e.message : "mesh error");
  }
}
