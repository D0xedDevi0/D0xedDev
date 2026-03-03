import { NextRequest, NextResponse } from "next/server";
import { agentRegistry } from "@/lib/agent-registry";

interface RouteContext {
  params: Promise<{ id: string }>;
}

// GET /api/agents/[id] — get full agent profile with live stats.
export async function GET(
  _req: NextRequest,
  context: RouteContext,
) {
  try {
    const { id } = await context.params;
    const agent = await agentRegistry.getAgent(id);
    if (!agent) {
      return NextResponse.json(
        { status: "error", message: "Agent not found." },
        { status: 404 },
      );
    }

    const stats = await agentRegistry.getAgentStats(id);

    return NextResponse.json({
      status: "success",
      message: "🎉 Full agent details unlocked.",
      data: {
        ...agent,
        stats,
        recentActivity: [],
      },
    });
  } catch (err) {
    console.error("GET /api/agents/[id] error:", err);
    return NextResponse.json(
      { status: "error", message: "Failed to fetch agent." },
      { status: 500 },
    );
  }
}

// PATCH /api/agents/[id] — update agent profile (requires wallet signature).
// Body: { updates: Partial<AgentRecord>, signature: string, timestamp: number, wallet: string }
export async function PATCH(
  req: NextRequest,
  context: RouteContext,
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const { updates, signature, timestamp, wallet } = body;

    if (!signature || !timestamp || !wallet) {
      return NextResponse.json(
        {
          status: "error",
          message: "Missing required fields: wallet, signature, timestamp.",
        },
        { status: 400 },
      );
    }

    const agent = await agentRegistry.updateAgent(
      id,
      updates ?? {},
      wallet,
      signature,
      Number(timestamp),
    );

    return NextResponse.json({ status: "success", data: agent });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Update failed.";
    const status =
      message.includes("not found")
        ? 404
        : message.includes("Signature") || message.includes("Timestamp")
          ? 401
          : 400;
    return NextResponse.json({ status: "error", message }, { status });
  }
}
