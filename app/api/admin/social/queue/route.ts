import { NextRequest, NextResponse } from "next/server";
import { adminAuthErrorResponse, verifyAdminRequest } from "../../auth";
import {
  buildReplyQueueReceiptLedger,
  getReplyQueueActionPosture,
  getGlobalAlphaQueueInsight,
  applyReplyQueueAction,
  isReplyQueueAction,
  readReplyQueue,
  resolveReplyQueuePath,
  summarizeGlobalAlphaScoutQueue,
  summarizeReplyQueue,
  writeReplyQueue,
} from "../queue-model";

const REPLY_QUEUE_PATH = resolveReplyQueuePath();
const MAX_REGENERATED_REPLY_LENGTH = 280;

export async function GET(req: NextRequest) {
  const auth = verifyAdminRequest(req);
  if (auth.ok === false) return adminAuthErrorResponse(auth);

  const queue = await readReplyQueue(REPLY_QUEUE_PATH);
  const items = queue.items
    .slice()
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .map((item) => ({
      ...item,
      actionPosture: getReplyQueueActionPosture(item),
      globalAlpha: getGlobalAlphaQueueInsight(item),
    }));

  return NextResponse.json({
    status: "success",
    data: {
      timestamp: new Date().toISOString(),
      summary: summarizeReplyQueue(queue),
      globalAlphaSummary: summarizeGlobalAlphaScoutQueue(queue),
      items,
      receipts: queue.receipts.slice(0, 25),
      receiptLedger: buildReplyQueueReceiptLedger(queue),
      mode: "human-in-the-loop",
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = verifyAdminRequest(req);
  if (auth.ok === false) return adminAuthErrorResponse(auth);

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
