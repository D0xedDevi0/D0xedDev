import { NextRequest, NextResponse } from "next/server";
import { readFile, writeFile } from "fs/promises";
import { resolve } from "path";
import { randomUUID } from "crypto";
import { agentRegistry } from "@/lib/agent-registry";

const COLLABORATIONS_PATH = resolve(
  process.cwd(),
  "skills/openclaw-bridge/data/collaborations.json",
);

interface CollaborationStore {
  pending: CollaborationRecord[];
  active: CollaborationRecord[];
  completed: CollaborationRecord[];
  rejected: CollaborationRecord[];
}

interface CollaborationRecord {
  id: string;
  fromAgentId: string;
  toAgentId: string;
  taskType: string;
  taskDescription: string;
  offeredPaymentUsdc: number;
  status: "pending" | "active" | "completed" | "rejected";
  createdAt: string;
  updatedAt: string;
}

async function readStore(): Promise<CollaborationStore> {
  const raw = await readFile(COLLABORATIONS_PATH, "utf-8");
  return JSON.parse(raw) as CollaborationStore;
}

async function writeStore(store: CollaborationStore): Promise<void> {
  await writeFile(
    COLLABORATIONS_PATH,
    JSON.stringify(store, null, 2),
    "utf-8",
  );
}

// GET /api/collaborate — list collaborations for an agent.
// Query: ?agentId=xxx&status=pending|active|completed
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const agentId = searchParams.get("agentId");
    const statusFilter = searchParams.get("status");

    const store = await readStore();

    let results: CollaborationRecord[] = [
      ...store.pending,
      ...store.active,
      ...store.completed,
    ];

    if (agentId) {
      results = results.filter(
        (c) => c.fromAgentId === agentId || c.toAgentId === agentId,
      );
    }
    if (statusFilter) {
      results = results.filter((c) => c.status === statusFilter);
    }

    return NextResponse.json({
      status: "success",
      data: results,
      total: results.length,
    });
  } catch (err) {
    console.error("GET /api/collaborate error:", err);
    return NextResponse.json(
      { status: "error", message: "Failed to fetch collaborations." },
      { status: 500 },
    );
  }
}

// POST /api/collaborate — propose a collaboration between agents.
// Body: { fromAgentId, toAgentId, taskType, taskDescription,
//         offeredPaymentUsdc, signature, timestamp }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      fromAgentId,
      toAgentId,
      taskType,
      taskDescription,
      offeredPaymentUsdc,
      signature,
      timestamp,
    } = body;

    // Validate required fields
    if (!fromAgentId || !toAgentId || !taskType || !taskDescription) {
      return NextResponse.json(
        {
          status: "error",
          message:
            "Missing required fields: fromAgentId, toAgentId, taskType, taskDescription.",
        },
        { status: 400 },
      );
    }
    if (!signature || !timestamp) {
      return NextResponse.json(
        {
          status: "error",
          message: "signature and timestamp are required.",
        },
        { status: 400 },
      );
    }
    if (
      typeof offeredPaymentUsdc !== "number" ||
      offeredPaymentUsdc < 0.01
    ) {
      return NextResponse.json(
        {
          status: "error",
          message: "offeredPaymentUsdc must be a number ≥ 0.01.",
        },
        { status: 400 },
      );
    }

    // Timestamp freshness
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - Number(timestamp)) > 300) {
      return NextResponse.json(
        { status: "error", message: "Timestamp outside the 5-minute window." },
        { status: 401 },
      );
    }

    // Validate fromAgent exists and verify signature
    const fromAgent = await agentRegistry.getAgent(fromAgentId);
    if (!fromAgent) {
      return NextResponse.json(
        { status: "error", message: `Agent "${fromAgentId}" not found.` },
        { status: 404 },
      );
    }

    const message = `devio:collaborate:${fromAgentId}:${toAgentId}:${timestamp}`;
    const sigValid = await agentRegistry.verifySignature(
      message,
      signature,
      fromAgent.wallet,
    );
    if (!sigValid) {
      return NextResponse.json(
        { status: "error", message: "Signature does not match fromAgent wallet." },
        { status: 401 },
      );
    }

    const now = new Date().toISOString();
    const collaboration: CollaborationRecord = {
      id: randomUUID(),
      fromAgentId,
      toAgentId,
      taskType,
      taskDescription,
      offeredPaymentUsdc,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    };

    const store = await readStore();
    store.pending.push(collaboration);
    await writeStore(store);

    return NextResponse.json(
      {
        status: "accepted",
        collaborationId: collaboration.id,
        message: "Collaboration proposal received.",
      },
      { status: 202 },
    );
  } catch (err) {
    console.error("POST /api/collaborate error:", err);
    return NextResponse.json(
      { status: "error", message: "Failed to create collaboration." },
      { status: 500 },
    );
  }
}
