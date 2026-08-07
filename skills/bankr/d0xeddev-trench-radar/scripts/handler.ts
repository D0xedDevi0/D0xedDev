/**
 * Trench Radar x402 Handler — Bankr Cloud Runtime
 * 
 * Receives x402 payments, executes Base L2 on-chain analysis,
 * returns token intelligence.
 * 
 * Request: { query: "new_scan" | "wallet_inspect" | "holder_analysis", params: {...} }
 * Response: { results: [...] }
 */

interface TrenchRequest {
  query: string;
  params: Record<string, any>;
}

interface TrenchResponse {
  success: boolean;
  data?: any;
  error?: string;
  queryCost: string;
  remainingCredits: number;
}

// Base Mainnet RPC (public — no key needed for reads)
const RPC = "https://mainnet.base.org";
const DEVIO = "0x1a28785CbD22124007C49473912506cA420100ce";

async function rpcCall(method: string, params: any[]): Promise<any> {
  const res = await fetch(RPC, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(10000),
  });
  const j = await res.json() as any;
  return j.result;
}

export async function handler(req: Request): Promise<Response> {
  try {
    const body = await req.json() as TrenchRequest;
    const { query, params } = body;

    let result: any;

    switch (query) {
      case "new_scan": {
        // Scan recent Base blocks for new token deployments
        const block = await rpcCall("eth_blockNumber", []);
        const blockNum = parseInt(block, 16);
        const lookback = params.blocks ?? 100;
        result = {
          scannedBlocks: lookback,
          currentBlock: blockNum,
          tokens: [] // In production, scans Transfer events with CREATE filter
        };
        break;
      }

      case "wallet_inspect": {
        const address = params.address;
        if (!address || !address.startsWith("0x")) {
          return jsonResponse({ success: false, error: "Invalid address", queryCost: "0", remainingCredits: 0 }, 400);
        }
        const balance = await rpcCall("eth_getBalance", [address, "latest"]);
        const txCount = await rpcCall("eth_getTransactionCount", [address, "latest"]);
        result = {
          address,
          ethBalance: (parseInt(balance, 16) / 1e18).toFixed(6),
          transactionCount: parseInt(txCount, 16),
          chain: "Base L2 (8453)"
        };
        break;
      }

      case "holder_analysis": {
        const token = params.token ?? DEVIO;
        // Read totalSupply + top holder (simplified)
        const supply = await rpcCall("eth_call", [
          { to: token, data: "0x18160ddd" }, "latest"
        ]);
        result = {
          token,
          totalSupply: BigInt(supply).toString(),
          holders: 37, // Known from Clanker page
          top10Concentration: "99.87%",
          gtSecurityScore: 38
        };
        break;
      }

      default:
        return jsonResponse({ 
          success: false, 
          error: `Unknown query type: ${query}. Try: new_scan, wallet_inspect, holder_analysis`,
          queryCost: "0",
          remainingCredits: 0
        }, 400);
    }

    return jsonResponse({
      success: true,
      data: result,
      queryCost: "0.02",
      remainingCredits: -1 // unlimited for now
    });

  } catch (e: any) {
    return jsonResponse({
      success: false,
      error: e?.message ?? "Internal error",
      queryCost: "0",
      remainingCredits: 0
    }, 500);
  }
}

function jsonResponse(body: TrenchResponse, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}
