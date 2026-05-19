import { NextResponse } from "next/server";

export function adminRuntimeUnavailableResponse() {
  return NextResponse.json(
    {
      status: "error",
      message: "x402 backend unreachable.",
      operatorStatus: {
        adminShell: "online",
        backend: "unreachable",
        nextAction:
          "Verify X402_SERVER_URL, x402 process health, and reverse-proxy reachability from the Next.js runtime host.",
      },
    },
    { status: 503 },
  );
}
