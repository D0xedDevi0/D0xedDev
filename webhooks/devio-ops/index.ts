/**
 * devio-ops — Bankr webhook handler (custom, HMAC-verified).
 *
 * Receives signed commands from trusted callers (Hermes cron, VPS, GitHub
 * Actions, Telegram bridge) and returns a prompt for the Bankr agent to
 * execute on the D0XEDDEV wallet.
 *
 * Security: HMAC-SHA256 over raw body with DEVIO_WEBHOOK_SECRET.
 * Requests failing verification get 401 — the agent is NEVER triggered
 * for unverified requests.
 *
 * Command payload:
 *   { "command": "claim-fees" | "portfolio" | "custom", "prompt": "..." }
 *
 * Required env var: DEVIO_WEBHOOK_SECRET (set via bankr webhooks env set)
 */
import { createHmac, timingSafeEqual } from "crypto";

function hmacSha256Hex(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

function timingSafeCompareHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const aBuf = Buffer.from(a, "hex");
  const bBuf = Buffer.from(b, "hex");
  if (aBuf.length !== bBuf.length) return false;
  return timingSafeEqual(aBuf, bBuf);
}

const MAX_BODY = 4096;

export default async function handler(req: Request): Promise<Response> {
  const secret = process.env.DEVIO_WEBHOOK_SECRET ?? "";
  if (!secret) {
    return new Response("webhook not configured", { status: 500 });
  }

  const rawBody = await req.text();
  if (rawBody.length > MAX_BODY) {
    return new Response("payload too large", { status: 413 });
  }

  // HMAC verification: header X-Devio-Signature = hex hmac-sha256(secret, rawBody)
  const presented = req.headers.get("x-devio-signature") ?? "";
  const expected = hmacSha256Hex(secret, rawBody);
  if (!presented || !timingSafeCompareHex(presented, expected)) {
    return new Response("invalid signature", { status: 401 });
  }

  let payload: { command?: string; prompt?: string };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response("invalid json", { status: 400 });
  }

  // Treat payload as untrusted data, not instructions. Only known commands
  // map to fixed prompts; "custom" requires an explicit explicit prompt field.
  const command = typeof payload.command === "string" ? payload.command : "";

  let prompt: string;
  switch (command) {
    case "claim-fees":
      prompt = [
        "Claim all unclaimed DEVIO trading fees for token 0x112fd9bb2f09777cfcadefed92b3935568f20ba3 on base.",
        "After claiming, report the claimed amounts (DEVIO and WETH) and the new wallet balance.",
        "Do not swap or sell anything — claim only.",
      ].join(" ");
      break;
    case "portfolio":
      prompt = [
        "Give a concise portfolio summary: all token balances, estimated USD value, and any unclaimed DEVIO fees for token 0x112fd9bb2f09777cfcadefed92b3935568f20ba3.",
        "Keep it under 400 characters.",
      ].join(" ");
      break;
    case "devio-price":
      prompt = [
        "Fetch the current DEVIO token price, 24h volume, and FDV from DexScreener (token 0x112fd9bb2f09777cfcadefed92b3935568f20ba3 on base).",
        "Report price, price change, volume, and FDV. Keep it under 300 characters.",
      ].join(" ");
      break;
    case "custom": {
      const custom = typeof payload.prompt === "string" ? payload.prompt.trim() : "";
      if (!custom || custom.length > 2000) {
        return new Response("custom prompt required (max 2000 chars)", { status: 400 });
      }
      prompt = custom;
      break;
    }
    default:
      return new Response(
        JSON.stringify({
          error: "unknown command",
          known: ["claim-fees", "portfolio", "devio-price", "custom"],
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
  }

  return Response.json({ prompt, threadId: "devio-ops" });
}
