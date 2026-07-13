import { type NextRequest, NextResponse } from "next/server";
import { getX402ApiBase } from "./x402-upstream";

/** Build the forwarded headers object from the incoming request. */
function buildForwardHeaders(req: NextRequest): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const xPayment = req.headers.get("x-payment");
  const paymentSig = req.headers.get("payment-signature");
  if (xPayment) headers["x-payment"] = xPayment;
  if (paymentSig) headers["payment-signature"] = paymentSig;
  return headers;
}

/** Translate an upstream 402 response into a Next.js 402 with payment-required header. */
async function handle402(upstreamRes: Response): Promise<NextResponse> {
  const paymentRequired = upstreamRes.headers.get("payment-required");
  let body: unknown;
  try {
    body = await upstreamRes.json();
  } catch {
    body = { status: "error", message: "Payment required." };
  }
  const nextRes = NextResponse.json(body, { status: 402 });
  if (paymentRequired) nextRes.headers.set("payment-required", paymentRequired);
  return nextRes;
}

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
  const targetUrl = new URL(`${getX402ApiBase()}${serverPath}`);
  req.nextUrl.searchParams.forEach((value, key) => {
    if (!targetUrl.searchParams.has(key)) {
      targetUrl.searchParams.append(key, value);
    }
  });

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(targetUrl, {
      headers: buildForwardHeaders(req),
      // Disable Next.js cache for payment-gated routes
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      { status: "error", message: "Could not reach x402 server." },
      { status: 503 },
    );
  }

  if (upstreamRes.status === 402) return handle402(upstreamRes);

  if (!upstreamRes.ok) {
    return NextResponse.json(
      { status: "error", message: "Failed to fetch data from x402 server." },
      { status: upstreamRes.status },
    );
  }

  const data: unknown = await upstreamRes.json();
  return NextResponse.json(data);
}

/**
 * Proxy a POST request to the x402 Express server.
 *
 * Forwards the x-payment / payment-signature headers AND the request body so
 * the Express paymentMiddleware can validate the payment and the route handler
 * can process the payload.  When the upstream returns 402, the PAYMENT-REQUIRED
 * header is forwarded back to the browser.
 */
export async function proxyX402Post(
  serverPath: string,
  req: NextRequest,
): Promise<NextResponse> {
  let bodyText: string;
  try {
    bodyText = await req.text();
  } catch {
    bodyText = "";
  }

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(`${getX402ApiBase()}${serverPath}`, {
      method: "POST",
      headers: buildForwardHeaders(req),
      body: bodyText,
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      { status: "error", message: "Could not reach x402 server." },
      { status: 503 },
    );
  }

  if (upstreamRes.status === 402) return handle402(upstreamRes);

  if (!upstreamRes.ok) {
    return NextResponse.json(
      { status: "error", message: "Failed to post data to x402 server." },
      { status: upstreamRes.status },
    );
  }

  const data: unknown = await upstreamRes.json();
  return NextResponse.json(data);
}
