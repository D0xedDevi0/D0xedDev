import { NextRequest, NextResponse } from "next/server";
import { agentRegistry, RegistryStorageError } from "@/lib/agent-registry";

/**
 * The public agent directory is durable on the VPS, not on this host.
 *
 * This route used to read and write a JSON file next to the deployment. On a
 * serverless host that file is read-only, so registrations could never land and
 * every read answered `[]` — indistinguishable from "nobody has registered".
 *
 * The seller plane on the VPS already owns a Postgres-backed registry with
 * signature-gated writes (devio-x402-server/routes/agents.js). This route is now
 * a thin client of it: reads and writes go upstream, and the local file store is
 * only a development fallback. `storage` tells the caller which one answered.
 */
const UPSTREAM_BASE = (
  process.env.AGENT_REGISTRY_UPSTREAM ?? "https://api.d0xeddev.com/x402-api"
).replace(/\/+$/, "");
const UPSTREAM_TIMEOUT_MS = 6000;

type UpstreamFailure = {
  ok: false;
  answered: boolean;
  status?: number;
  body?: Record<string, unknown>;
  reason: string;
};

type UpstreamOk = { ok: true; body: Record<string, unknown> };

async function callUpstream(
  path: string,
  init?: { method?: string; body?: string },
): Promise<UpstreamOk | UpstreamFailure> {
  try {
    const res = await fetch(`${UPSTREAM_BASE}${path}`, {
      method: init?.method ?? "GET",
      body: init?.body,
      cache: "no-store",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      headers: { "content-type": "application/json" },
    });
    const text = await res.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    } catch {
      return {
        ok: false,
        answered: true,
        status: res.status,
        reason: `upstream returned non-JSON (${res.status})`,
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        answered: true,
        status: res.status,
        body: parsed ?? undefined,
        reason:
          (typeof parsed?.message === "string" && parsed.message) ||
          `upstream ${res.status}`,
      };
    }
    return { ok: true, body: parsed ?? {} };
  } catch (err) {
    const name = (err as Error)?.name;
    return {
      ok: false,
      answered: false,
      reason:
        name === "TimeoutError" || name === "AbortError"
          ? "registry upstream timed out"
          : "registry upstream unreachable",
    };
  }
}

// GET /api/agents — list registered agents with optional filters.
// Query params: ?status=active&capability=trading-signals&sort=newest&page=1
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") ?? undefined;
  const capability = searchParams.get("capability") ?? undefined;
  const sort = searchParams.get("sort") ?? "newest";
  const page = parseInt(searchParams.get("page") ?? "1", 10);

  const qs = new URLSearchParams();
  if (status) qs.set("status", status);
  if (capability) qs.set("capability", capability);
  if (sort) qs.set("sort", sort);

  const upstream = await callUpstream(
    `/api/agents${qs.toString() ? `?${qs.toString()}` : ""}`,
  );
  if (upstream.ok) {
    const data = Array.isArray(upstream.body.data) ? upstream.body.data : [];
    return NextResponse.json({
      status: "success",
      data,
      total:
        typeof upstream.body.total === "number"
          ? upstream.body.total
          : data.length,
      page,
      storage: "durable",
      ...(upstream.body.degraded ? { degraded: true } : {}),
    });
  }

  // Upstream is the source of truth. Falling back is only honest if we say so.
  try {
    const { agents, total } = await agentRegistry.listAgents({
      status: status as "active" | "inactive" | "suspended" | undefined,
      capability,
      sort: sort as "newest" | "oldest" | "name",
      page,
    });
    return NextResponse.json({
      status: "success",
      data: agents,
      total,
      page,
      storage: agentRegistry.storageStatus(),
      degraded: true,
      reason: upstream.reason,
    });
  } catch (err) {
    console.error("GET /api/agents error:", err);
    return NextResponse.json(
      {
        status: "error",
        message: "Failed to fetch agents.",
        reason: upstream.reason,
      },
      { status: 503 },
    );
  }
}

// POST /api/agents — register a new agent (requires wallet signature).
// Body: { name, wallet, description?, capabilities?, endpoint_url?, pricing_usdc?,
//         avatar_url?, signature, timestamp }
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { status: "error", message: "Request body must be JSON." },
      { status: 400 },
    );
  }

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

  const upstream = await callUpstream("/api/agents", {
    method: "POST",
    body: JSON.stringify(body),
  });

  if (upstream.ok) {
    const data = (upstream.body.data ?? {}) as Record<string, unknown>;
    return NextResponse.json(
      { status: "success", data, ok: true, agentId: data.id, storage: "durable" },
      { status: 201 },
    );
  }

  // A validation or signature rejection belongs to the caller: pass it through.
  if (upstream.answered) {
    return NextResponse.json(
      upstream.body ?? { status: "error", message: upstream.reason },
      { status: upstream.status ?? 502 },
    );
  }

  // Upstream is down. The local store cannot hold the registration on this host,
  // so say that plainly instead of returning a 201 for a record that vanishes.
  try {
    const agent = await agentRegistry.register({
      name: body.name as string,
      wallet: body.wallet as string,
      description: body.description as string | undefined,
      capabilities: body.capabilities as string[] | undefined,
      endpoint_url: body.endpoint_url as string | undefined,
      pricing_usdc:
        body.pricing_usdc != null ? Number(body.pricing_usdc) : undefined,
      avatar_url: body.avatar_url as string | undefined,
      signature: body.signature as string,
      timestamp: Number(body.timestamp),
    });
    return NextResponse.json(
      {
        status: "success",
        data: agent,
        ok: true,
        agentId: agent.id,
        storage: agentRegistry.storageStatus(),
        degraded: true,
        reason: upstream.reason,
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof RegistryStorageError) {
      return NextResponse.json(
        {
          status: "error",
          code: err.code,
          message: `${upstream.reason}. Durable registry storage is not reachable from this host.`,
          storage: agentRegistry.storageStatus(),
        },
        { status: 503 },
      );
    }
    const message = err instanceof Error ? err.message : "Registration failed.";
    return NextResponse.json({ status: "error", message }, { status: 400 });
  }
}
