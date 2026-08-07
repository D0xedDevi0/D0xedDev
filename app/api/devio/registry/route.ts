import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

function loadRegistry() {
  const filePath = path.resolve(
    process.cwd(),
    "data",
    "devio-token-registry.json",
  );
  const raw = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(raw);
}

/**
 * GET /api/devio/registry
 *   ?address=<0x...> → classify an address (REAL-NEW / REAL-OLD / COPYCAT / UNRELATED)
 *   no params        → serve the full canonical DEVIO token registry
 *
 * Public, no auth required. Cache-friendly.
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const address = searchParams.get("address")?.toLowerCase();

    // Classification mode
    if (address) {
      const registry = loadRegistry();
      const tokens = registry.tokens || [];
      const copycats = registry.knownCopycats || [];

      const real = tokens.find(
        (t: any) => t.contract?.toLowerCase() === address,
      );
      if (real) {
        return NextResponse.json({
          address,
          verdict: real.status === "active" ? "REAL-NEW" : "REAL-OLD",
          token: real,
        });
      }

      const copycat = copycats.find(
        (c: any) => c.contract?.toLowerCase() === address,
      );
      if (copycat) {
        return NextResponse.json({
          address,
          verdict: "COPYCAT",
          token: copycat,
        });
      }

      return NextResponse.json({
        address,
        verdict: "UNRELATED",
        token: null,
      });
    }

    // Full registry mode
    const data = loadRegistry();
    return NextResponse.json(data, {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=86400",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err) {
    console.error("Registry error:", err);
    return NextResponse.json(
      { error: "Registry unavailable" },
      { status: 500 },
    );
  }
}
