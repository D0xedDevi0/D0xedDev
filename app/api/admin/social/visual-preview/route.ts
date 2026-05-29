import { resolve } from "path";
import { NextRequest, NextResponse } from "next/server";
import { adminAuthErrorResponse, verifyAdminRequest } from "../../auth";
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
export async function GET(req: NextRequest) {
  const auth = verifyAdminRequest(req);
  if (auth.ok === false) return adminAuthErrorResponse(auth);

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
