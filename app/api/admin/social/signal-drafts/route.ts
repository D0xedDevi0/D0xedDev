import { readFile } from "fs/promises";
import { resolve } from "path";
import { NextRequest, NextResponse } from "next/server";
import { getAddress, verifyMessage } from "ethers";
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
  const auth = verifyAdmin(req);
  if (auth.ok === false) {
    return NextResponse.json(
      { status: "error", message: auth.message },
      { status: auth.status },
    );
  }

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
