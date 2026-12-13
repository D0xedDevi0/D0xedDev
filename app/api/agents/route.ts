import { NextRequest, NextResponse } from "next/server";
import { agentRegistry, RegistryStorageError } from "@/lib/agent-registry";

// GET /api/agents — list registered agents with optional filters.
// Query params: ?status=active&capability=trading-signals&sort=newest&page=1
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") as
      | "active"
      | "inactive"
      | "suspended"
      | null;
    const capability = searchParams.get("capability") ?? undefined;
    const sort = (searchParams.get("sort") ?? "newest") as
      | "newest"
      | "oldest"
      | "name";
    const page = parseInt(searchParams.get("page") ?? "1", 10);

    const { agents, total } = await agentRegistry.listAgents({
      status: status ?? undefined,
      capability,
      sort,
      page,
    });

    // `storage` lets a client tell "no agents yet" apart from "this runtime
    // cannot hold registrations" — an empty list alone cannot say which.
    return NextResponse.json({
      status: "success",
      data: agents,
      total,
      page,
      storage: agentRegistry.storageStatus(),
    });
  } catch (err) {
    console.error("GET /api/agents error:", err);
    return NextResponse.json(
      { status: "error", message: "Failed to fetch agents." },
      { status: 500 },
    );
  }
}

// POST /api/agents — register a new agent (requires wallet signature).
// Body: { name, wallet, description?, capabilities?, endpoint_url?, pricing_usdc?,
//         avatar_url?, signature, timestamp }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    if (!body.signature || !body.timestamp) {
      return NextResponse.json(
        {
          status: "error",
          message:
            "Missing required fields: signature and timestamp are required for registration.",
        },
        { status: 400 },
      );
    }

    const agent = await agentRegistry.register({
      name: body.name,
      wallet: body.wallet,
      description: body.description,
      capabilities: body.capabilities,
      endpoint_url: body.endpoint_url,
      pricing_usdc:
        body.pricing_usdc != null ? Number(body.pricing_usdc) : undefined,
      avatar_url: body.avatar_url,
      signature: body.signature,
      timestamp: Number(body.timestamp),
    });

    return NextResponse.json(
      { status: "success", data: agent, ok: true, agentId: agent.id },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof RegistryStorageError) {
      return NextResponse.json(
        {
          status: "error",
          code: err.code,
          message: err.message,
          storage: agentRegistry.storageStatus(),
        },
        { status: 503 },
      );
    }
    const message = err instanceof Error ? err.message : "Registration failed.";
    const status =
      message.includes("already registered") ||
      message.includes("Wallet") ||
      message.includes("name")
        ? 400
        : message.includes("Signature") || message.includes("Timestamp")
          ? 401
          : 500;
    return NextResponse.json({ status: "error", message }, { status });
  }
}
