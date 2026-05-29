import { readFile } from "fs/promises";
import { resolve } from "path";
import { NextRequest, NextResponse } from "next/server";
import { adminAuthErrorResponse, verifyAdminRequest } from "../../auth";
import { normalizeTradingSignalIntel } from "../../../../lib/public-status";
import {
  applySignalDraftAction,
  isSignalDraftAction,
  readSignalDraftQueue,
  summarizeSignalDraftQueue,
  syncSignalDraftQueue,
  writeSignalDraftQueue,
} from "../signal-draft-model";

const SIGNALS_LOG_PATH = resolve(
  process.cwd(),
  "skills/trading-engine/data/signals-log.json",
);
const SIGNAL_DRAFT_QUEUE_PATH = resolve(
  process.cwd(),
  "skills/social-engine/data/signal-draft-queue.json",
);
async function readTradingSignals() {
  try {
    const raw = await readFile(SIGNALS_LOG_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    return normalizeTradingSignalIntel({
      timestamp: new Date().toISOString(),
      signals: Array.isArray(parsed?.signals) ? parsed.signals : [],
      maxLossEth: Number(process.env.TRADING_DAILY_LOSS_LIMIT_ETH ?? 0.05),
      maxSlippageBps: Number(process.env.TRADING_MAX_SLIPPAGE_BPS ?? 500),
      maxOpenPositions: Number(process.env.MAX_OPEN_POSITIONS ?? 3),
    });
  } catch {
    return normalizeTradingSignalIntel({
      timestamp: new Date().toISOString(),
      signals: [],
    });
  }
}

export async function GET(req: NextRequest) {
  const auth = verifyAdminRequest(req);
  if (auth.ok === false) return adminAuthErrorResponse(auth);

  const signalIntel = await readTradingSignals();
  const currentQueue = await readSignalDraftQueue(SIGNAL_DRAFT_QUEUE_PATH);
  const syncedQueue = syncSignalDraftQueue(currentQueue, signalIntel.signals);
  if (
    syncedQueue.items.length !== currentQueue.items.length ||
    syncedQueue.receipts.length !== currentQueue.receipts.length
  ) {
    await writeSignalDraftQueue(SIGNAL_DRAFT_QUEUE_PATH, syncedQueue);
  }

  const items = syncedQueue.items
    .slice()
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  return NextResponse.json({
    status: "success",
    data: {
      timestamp: new Date().toISOString(),
      summary: summarizeSignalDraftQueue(syncedQueue),
      tradingSummary: signalIntel.summary,
      safety: signalIntel.safety,
      items,
      receipts: syncedQueue.receipts.slice(0, 25),
      mode: "review-first",
      livePostingEnabled: false,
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
  const editedText =
    typeof input.editedText === "string" ? input.editedText.trim() : undefined;

  if (!id) {
    return NextResponse.json(
      { status: "error", message: '"id" is required.' },
      { status: 400 },
    );
  }
  if (!isSignalDraftAction(action)) {
    return NextResponse.json(
      { status: "error", message: "Invalid signal draft action." },
      { status: 400 },
    );
  }

  try {
    const currentQueue = await readSignalDraftQueue(SIGNAL_DRAFT_QUEUE_PATH);
    const result = applySignalDraftAction(currentQueue, {
      id,
      action,
      actor: auth.actor,
      note,
      editedText,
    });
    await writeSignalDraftQueue(SIGNAL_DRAFT_QUEUE_PATH, result.queue);

    return NextResponse.json({
      status: "success",
      data: {
        item: result.item,
        receipt: result.receipt,
        summary: summarizeSignalDraftQueue(result.queue),
        livePostingEnabled: false,
      },
    });
  } catch (err) {
    const message = (err as Error).message || "Signal draft action failed.";
    return NextResponse.json({ status: "error", message }, { status: 404 });
  }
}
