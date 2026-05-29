import { resolve } from "path";
import { NextRequest, NextResponse } from "next/server";
import { adminAuthErrorResponse, verifyAdminRequest } from "../../../auth";
import { readReplyQueue, writeReplyQueue } from "../../queue-model";
import { appendLivePostAuditReceipt } from "../../live-post-audit";
import { replyToTweet } from "./twitter-post-client";

const REPLY_QUEUE_PATH = resolve(
  process.cwd(),
  "skills/social-engine/data/reply-queue.json",
);
const LIVE_POST_AUDIT_PATH = resolve(
  process.cwd(),
  "skills/social-engine/data/live-post-audit.json",
);
const MAX_REPLY_LENGTH = 280;
const LIVE_POSTING_APPROVAL = "APPROVE EXECUTION";

function livePostingConfigured() {
  return Boolean(
    process.env.SOCIAL_DRY_RUN === "false" &&
    process.env.SOCIAL_LIVE_POSTING_APPROVED === LIVE_POSTING_APPROVAL &&
    process.env.TWITTER_API_KEY &&
    process.env.TWITTER_API_SECRET &&
    process.env.TWITTER_ACCESS_TOKEN &&
    (process.env.TWITTER_ACCESS_SECRET ||
      process.env.TWITTER_ACCESS_TOKEN_SECRET),
  );
}

export async function POST(req: NextRequest) {
  const auth = verifyAdminRequest(req);
  if (auth.ok === false) return adminAuthErrorResponse(auth);

  if (!livePostingConfigured()) {
    return NextResponse.json(
      {
        status: "error",
        message:
          "Controlled live reply posting is locked. Required: SOCIAL_DRY_RUN=false, SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION, and X write credentials.",
      },
      { status: 423 },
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
  const finalReply =
    typeof input.finalReply === "string" ? input.finalReply.trim() : "";
  const note = typeof input.note === "string" ? input.note.trim() : undefined;

  if (!id)
    return NextResponse.json(
      { status: "error", message: '"id" is required.' },
      { status: 400 },
    );
  if (!finalReply)
    return NextResponse.json(
      { status: "error", message: '"finalReply" is required.' },
      { status: 400 },
    );
  if (finalReply.length > MAX_REPLY_LENGTH) {
    return NextResponse.json(
      {
        status: "error",
        message: `Final reply must be ${MAX_REPLY_LENGTH} chars or less.`,
      },
      { status: 400 },
    );
  }

  const queue = await readReplyQueue(REPLY_QUEUE_PATH);
  const itemIndex = queue.items.findIndex((item) => item.id === id);
  if (itemIndex === -1) {
    return NextResponse.json(
      { status: "error", message: "Reply queue item not found." },
      { status: 404 },
    );
  }
  const item = queue.items[itemIndex];
  if (item.status !== "approved") {
    return NextResponse.json(
      {
        status: "error",
        message: "Only approved reply queue items can be posted.",
      },
      { status: 409 },
    );
  }
  if (item.riskFlags.length > 0 && note !== LIVE_POSTING_APPROVAL) {
    return NextResponse.json(
      {
        status: "error",
        message:
          "Risk-flagged replies require note exactly: APPROVE EXECUTION.",
      },
      { status: 409 },
    );
  }
  if (finalReply !== item.proposedReply) {
    return NextResponse.json(
      {
        status: "error",
        message:
          "Final reply must match the currently approved proposedReply. Regenerate/edit, approve again, then post.",
      },
      { status: 409 },
    );
  }

  const posted = await replyToTweet(item.mentionId, finalReply);
  const now = new Date().toISOString();
  const receipt = {
    id: `${item.id}-posted-${posted.id}`,
    queueItemId: item.id,
    action: "posted" as const,
    actor: auth.actor,
    ...(note ? { note } : {}),
    ...(item.proposedReply !== finalReply
      ? { previousReply: item.proposedReply }
      : {}),
    finalReply,
    platformPostId: posted.id,
    createdAt: now,
  };

  const updatedItem = {
    ...item,
    proposedReply: finalReply,
    status: "posted" as const,
    updatedAt: now,
  };
  const nextQueue = {
    items: queue.items.map((queueItem, index) =>
      index === itemIndex ? updatedItem : queueItem,
    ),
    receipts: [receipt, ...queue.receipts],
  };
  await writeReplyQueue(REPLY_QUEUE_PATH, nextQueue);
  await appendLivePostAuditReceipt(LIVE_POST_AUDIT_PATH, {
    id: receipt.id,
    queueItemId: item.id,
    mentionId: item.mentionId,
    platform: "x",
    platformPostId: posted.id,
    text: posted.text,
    actor: auth.actor,
    ...(note ? { note } : {}),
    dryRun: posted.dryRun,
    createdAt: now,
  });

  return NextResponse.json({
    status: "success",
    data: {
      item: updatedItem,
      receipt,
      livePostingEnabled: true,
    },
  });
}
