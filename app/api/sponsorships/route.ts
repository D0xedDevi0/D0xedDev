import { NextResponse } from "next/server";

const X402_API_BASE =
  process.env.X402_SERVER_URL ||
  process.env.NEXT_PUBLIC_X402_SERVER_URL ||
  "https://admin.d0xeddev.com";

function buildProxyHeaders(req: Request): Headers {
  const headers = new Headers();
  headers.set("Content-Type", "application/json");

  const xForwardedFor = req.headers.get("x-forwarded-for");
  const xRealIp = req.headers.get("x-real-ip");
  if (xForwardedFor) headers.set("x-forwarded-for", xForwardedFor);
  if (xRealIp) headers.set("x-real-ip", xRealIp);

  return headers;
}

function withRateLimitHeaders(
  upstream: Response,
  res: NextResponse,
): NextResponse {
  const passthroughHeaders = [
    "retry-after",
    "x-ratelimit-limit",
    "x-ratelimit-remaining",
    "x-ratelimit-reset",
  ];

  for (const h of passthroughHeaders) {
    const value = upstream.headers.get(h);
    if (value) res.headers.set(h, value);
  }

  return res;
}

export async function GET() {
  try {
    const upstream = await fetch(`${X402_API_BASE}/api/sponsorships`, {
      cache: "no-store",
    });

    const payload = await upstream.json();
    const res = NextResponse.json(payload, { status: upstream.status });
    return withRateLimitHeaders(upstream, res);
  } catch (error) {
    console.error("GET /api/sponsorships proxy error:", error);
    return NextResponse.json(
      { status: "error", message: "Could not reach sponsorship service." },
      { status: 503 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.text();

    const upstream = await fetch(`${X402_API_BASE}/api/sponsorships`, {
      method: "POST",
      headers: buildProxyHeaders(req),
      body,
      cache: "no-store",
    });

    const payload = await upstream.json();
    const res = NextResponse.json(payload, { status: upstream.status });
    return withRateLimitHeaders(upstream, res);
  } catch (error) {
    console.error("POST /api/sponsorships proxy error:", error);
    return NextResponse.json(
      { status: "error", message: "Could not reach sponsorship service." },
      { status: 503 },
    );
  }
}
