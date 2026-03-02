import { type NextRequest, NextResponse } from "next/server";

/**
 * Proxy a GET request to the x402 Express server.
 *
 * Forwards the x-payment / payment-signature headers from the browser so that
 * the Express paymentMiddleware can validate them.  When the upstream returns
 * 402, the PAYMENT-REQUIRED header is forwarded back to the browser so that
 * the frontend x402 client can decode the payment requirements.
 */
export async function proxyX402Get(
  serverPath: string,
  req: NextRequest,
): Promise<NextResponse> {
  const apiBase =
    process.env.NEXT_PUBLIC_X402_SERVER_URL || "https://api.d0xeddev.com";

  // Forward x402 payment headers if present
  const forwardHeaders: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const xPayment = req.headers.get("x-payment");
  const paymentSig = req.headers.get("payment-signature");
  if (xPayment) forwardHeaders["x-payment"] = xPayment;
  if (paymentSig) forwardHeaders["payment-signature"] = paymentSig;

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(`${apiBase}${serverPath}`, {
      headers: forwardHeaders,
      // Disable Next.js cache for payment-gated routes
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      { status: "error", message: "Could not reach x402 server." },
      { status: 503 },
    );
  }

  if (upstreamRes.status === 402) {
    // Forward the 402 along with the PAYMENT-REQUIRED header so the browser
    // x402-client can decode the payment requirements.
    const paymentRequired = upstreamRes.headers.get("payment-required");
    let body: unknown;
    try {
      body = await upstreamRes.json();
    } catch {
      body = { status: "error", message: "Payment required." };
    }

    const nextRes = NextResponse.json(body, { status: 402 });
    if (paymentRequired)
      nextRes.headers.set("payment-required", paymentRequired);
    return nextRes;
  }

  if (!upstreamRes.ok) {
    return NextResponse.json(
      { status: "error", message: "Failed to fetch data from x402 server." },
      { status: upstreamRes.status },
    );
  }

  const data: unknown = await upstreamRes.json();
  return NextResponse.json(data);
}
