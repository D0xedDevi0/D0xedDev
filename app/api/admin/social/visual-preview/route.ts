import { resolve } from "path";
import { NextRequest, NextResponse } from "next/server";
import { getAddress, verifyMessage } from "ethers";
import {
  appendVisualPreviewReceipt,
  buildVisualPreview,
  createVisualPreviewReceipt,
  readVisualPreviewReceipts,
} from "./visual-preview-model";

const VISUAL_PREVIEW_RECEIPTS_PATH = resolve(
  process.cwd(),
  "skills/social-engine/data/visual-preview-receipts.json",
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

export async function GET(req: NextRequest) {
  const auth = verifyAdmin(req);
  if (auth.ok === false) {
    return NextResponse.json(
      { status: "error", message: auth.message },
      { status: auth.status },
    );
  }

  const file = await readVisualPreviewReceipts(VISUAL_PREVIEW_RECEIPTS_PATH);
  return NextResponse.json({
    status: "success",
    data: {
      timestamp: new Date().toISOString(),
      mode: "preview-only",
      providerCallsEnabled: false,
      livePostingEnabled: false,
      receipts: file.receipts.slice(0, 25),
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
  const text = typeof input.text === "string" ? input.text : "";
  const style = typeof input.style === "string" ? input.style : undefined;
  const topic = typeof input.topic === "string" ? input.topic : undefined;
  const platform =
    typeof input.platform === "string" ? input.platform : "twitter";
  const note = typeof input.note === "string" ? input.note : undefined;

  if (!text.trim()) {
    return NextResponse.json(
      { status: "error", message: '"text" is required for visual preview.' },
      { status: 400 },
    );
  }

  const preview = buildVisualPreview({ text, style, topic, platform });
  const receipt = createVisualPreviewReceipt(preview, {
    actor: auth.actor,
    note,
  });
  const receiptsFile = await appendVisualPreviewReceipt(
    VISUAL_PREVIEW_RECEIPTS_PATH,
    receipt,
  );

  return NextResponse.json({
    status: "success",
    data: {
      preview,
      receipt,
      receipts: receiptsFile.receipts.slice(0, 25),
      mode: "preview-only",
      providerCallsEnabled: false,
      livePostingEnabled: false,
    },
  });
}
