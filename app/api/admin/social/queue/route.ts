import { resolve } from "path";
import { NextRequest, NextResponse } from "next/server";
import { getAddress, verifyMessage } from "ethers";
import {
  applyReplyQueueAction,
  isReplyQueueAction,
  readReplyQueue,
  summarizeReplyQueue,
  writeReplyQueue,
} from "../queue-model";

const REPLY_QUEUE_PATH = resolve(
  process.cwd(),
  "skills/social-engine/data/reply-queue.json",
);
function normalizeAdminWallet(address: string): string | null {
  try {
    return getAddress(address.trim()).toLowerCase();
  } catch {
    return null;
  }
}

const ADMIN_WALLETS = (() => {
  const multi = process.env.TRUSTED_ADMIN_WALLETS;
  if (multi) {
    const parsed = new Set(
      multi
        .split(",")
        .map(normalizeAdminWallet)
        .filter((address): address is string => Boolean(address)),
    );
    if (parsed.size > 0) return parsed;
  }
  return new Set([
    (
      process.env.TRUSTED_ADMIN_WALLET ||
      process.env.ADMIN_WALLET ||
      "0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e"
    ).toLowerCase(),
  ]);
})();
const MAX_REGENERATED_REPLY_LENGTH = 280;

type AdminAuthResult =
  | { ok: true; actor: string }
  | { ok: false; status: number; message: string };

function authError(message: string, status: number): AdminAuthResult {
  return { ok: false, status, message };
}

function verifyAdmin(req: NextRequest): AdminAuthResult {
  const { searchParams, pathname } = new URL(req.url);
  const signature = searchParams.get("sig");
  const timestampRaw = searchParams.get("ts");
  const timestamp = Number(timestampRaw);

  if (!signature) return authError('"sig" query param is required.', 401);
  if (!timestamp || Number.isNaN(timestamp)) {
    return authError('"ts" query param is required.', 401);
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - timestamp) > 300) {
    return authError("Timestamp out of allowed window (±5 min).", 401);
  }

  const message = `devio:admin:${pathname}:${timestamp}`;
  try {
    const recovered = verifyMessage(message, signature);
    if (!ADMIN_WALLETS.has(recovered.toLowerCase())) {
      return authError("Signature does not match admin wallet.", 403);
    }
    return { ok: true as const, actor: recovered.toLowerCase() };
  } catch {
    return authError("Invalid signature.", 401);
  }
}

export async function GET(req: NextRequest) {
  const auth = verifyAdmin(req);
  if (auth.ok === false) {
    return NextResponse.json(
      { status: "error", message: auth.message },
      { status: auth.status },
    );
  }

  const queue = await readReplyQueue(REPLY_QUEUE_PATH);
  const items = queue.items
    .slice()
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  return NextResponse.json({
    status: "success",
    data: {
      timestamp: new Date().toISOString(),
      summary: summarizeReplyQueue(queue),
      items,
      receipts: queue.receipts.slice(0, 25),
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = verifyAdmin(req);
  if (auth.ok === false) {
    return NextResponse.json(
      { status: "error", message: auth.message },
      { status: auth.status },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { status: "error", message: "JSON body is required." },
      { status: 400 },
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { status: "error", message: "Body must be an object." },
      { status: 400 },
    );
  }

  const input = body as Record<string, unknown>;
  const id = typeof input.id === "string" ? input.id.trim() : "";
  const action = typeof input.action === "string" ? input.action.trim() : "";
  const note = typeof input.note === "string" ? input.note.trim() : undefined;
  const proposedReply =
    typeof input.proposedReply === "string"
      ? input.proposedReply.trim()
      : undefined;

  if (action === "posted") {
    return NextResponse.json(
      {
        status: "error",
        message:
          "Live posting from the admin reply queue is disabled until X write credentials are present and APPROVE EXECUTION is issued.",
      },
      { status: 423 },
    );
  }

  if (!id) {
    return NextResponse.json(
      { status: "error", message: '"id" is required.' },
      { status: 400 },
    );
  }
  if (!isReplyQueueAction(action)) {
    return NextResponse.json(
      { status: "error", message: "Invalid reply queue action." },
      { status: 400 },
    );
  }
  if (action === "regenerated" && !proposedReply) {
    return NextResponse.json(
      {
        status: "error",
        message: '"proposedReply" is required when regenerating.',
      },
      { status: 400 },
    );
  }
  if (
    action === "regenerated" &&
    proposedReply &&
    proposedReply.length > MAX_REGENERATED_REPLY_LENGTH
  ) {
    return NextResponse.json(
      {
        status: "error",
        message: `Regenerated reply must be ${MAX_REGENERATED_REPLY_LENGTH} chars or less.`,
      },
      { status: 400 },
    );
  }

  try {
    const currentQueue = await readReplyQueue(REPLY_QUEUE_PATH);
    const result = applyReplyQueueAction(currentQueue, {
      id,
      action,
      actor: auth.actor,
      note,
      proposedReply,
    });
    await writeReplyQueue(REPLY_QUEUE_PATH, result.queue);

    return NextResponse.json({
      status: "success",
      data: {
        item: result.item,
        receipt: result.receipt,
        summary: summarizeReplyQueue(result.queue),
      },
    });
  } catch (err) {
    const message = (err as Error).message || "Reply queue action failed.";
    return NextResponse.json({ status: "error", message }, { status: 404 });
  }
}
