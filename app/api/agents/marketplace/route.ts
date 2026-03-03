import { NextRequest, NextResponse } from "next/server";
import { agentRegistry } from "@/lib/agent-registry";

// GET /api/agents/marketplace — browse available agent services.
// Query params: ?capability=trading-signals&status=online
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const capability = searchParams.get("capability") ?? undefined;
    const statusFilter = searchParams.get("status") ?? undefined;

    const { agents } = await agentRegistry.listAgents({
      status: "active",
      capability,
    });

    const services = agents
      .filter((a) => a.endpointUrl)
      .map((a) => ({
        agentId: a.id,
        agentName: a.name,
        capabilities: a.capabilities,
        description: a.description,
        priceUsdc: a.pricingUsdc,
        endpointUrl: a.endpointUrl,
        rating: 5,
        totalCalls: 0,
        averageResponseMs: 0,
        status:
          statusFilter ??
          (a.status === "active" ? "online" : "offline"),
        avatarUrl: a.avatarUrl,
      }));

    // Collect unique capabilities for category browsing
    const categories = Array.from(
      new Set(agents.flatMap((a) => a.capabilities)),
    ).sort();

    const marketplaceStats = await agentRegistry.getMarketplaceStats();

    return NextResponse.json({
      status: "success",
      services,
      categories,
      totalServices: services.length,
      stats: marketplaceStats,
    });
  } catch (err) {
    console.error("GET /api/agents/marketplace error:", err);
    return NextResponse.json(
      { status: "error", message: "Failed to load marketplace." },
      { status: 500 },
    );
  }
}

// POST /api/agents/marketplace/invoke — call an agent's service.
// Body: { targetAgentId, capability, payload, callerWallet, signature }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { targetAgentId, capability, payload, callerWallet, signature } =
      body;

    if (!targetAgentId || !capability || !callerWallet || !signature) {
      return NextResponse.json(
        {
          status: "error",
          message:
            "Missing required fields: targetAgentId, capability, callerWallet, signature.",
        },
        { status: 400 },
      );
    }

    const target = await agentRegistry.getAgent(targetAgentId);
    if (!target) {
      return NextResponse.json(
        { status: "error", message: "Target agent not found." },
        { status: 404 },
      );
    }
    if (!target.endpointUrl) {
      return NextResponse.json(
        {
          status: "error",
          message: "Target agent has no registered endpoint.",
        },
        { status: 400 },
      );
    }
    if (!target.capabilities.includes(capability)) {
      return NextResponse.json(
        {
          status: "error",
          message: `Agent does not offer capability "${capability}".`,
        },
        { status: 400 },
      );
    }

    // Verify caller signature over "devio:marketplace:invoke:<targetAgentId>:<capability>"
    const message = `devio:marketplace:invoke:${targetAgentId}:${capability}`;
    const sigValid = await agentRegistry.verifySignature(
      message,
      signature,
      callerWallet,
    );
    if (!sigValid) {
      return NextResponse.json(
        { status: "error", message: "Invalid signature." },
        { status: 401 },
      );
    }

    // Forward request to target agent's endpoint
    let agentResponse: unknown = null;
    let forwardError: string | null = null;
    try {
      const fwdRes = await fetch(`${target.endpointUrl}/invoke`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ capability, payload, callerWallet }),
        signal: AbortSignal.timeout(15000),
      });
      agentResponse = await fwdRes.json();
    } catch (fwdErr) {
      forwardError =
        fwdErr instanceof Error ? fwdErr.message : "Agent endpoint unreachable";
    }

    // Record interaction (5% platform fee)
    await agentRegistry.recordMarketplaceCall(
      callerWallet,
      targetAgentId,
      capability,
      target.pricingUsdc,
    );

    // Update agent lastSeen
    await agentRegistry.recordActivity(targetAgentId, {
      type: "marketplace_call",
      timestamp: new Date().toISOString(),
      details: { capability, callerWallet },
    });

    return NextResponse.json({
      status: "success",
      agentId: targetAgentId,
      capability,
      platformFee: parseFloat((target.pricingUsdc * 0.05).toFixed(6)),
      agentRevenue: parseFloat((target.pricingUsdc * 0.95).toFixed(6)),
      response: agentResponse,
      error: forwardError,
    });
  } catch (err) {
    console.error("POST /api/agents/marketplace error:", err);
    return NextResponse.json(
      { status: "error", message: "Marketplace invocation failed." },
      { status: 500 },
    );
  }
}
