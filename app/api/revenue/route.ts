import { NextResponse } from "next/server";

const BANKR_API = "https://api.bankr.bot";
const RPC_URL = "https://mainnet.base.org";

const USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const FEE_RECIPIENT = "0xf8f96d9801b27046c6fbf662ba3a3b4baa68de83";
import { NEW_DEVIO_ADDRESS, DEVIO_PAIR_ADDRESS, RH_DEVIO_PAIR_ADDRESS, OLD_DEVIO_ADDRESS } from "@/app/lib/devio-registry";
import { computeRevenue, chainLabel } from "@/app/lib/revenue-accounting";

/**
 * The CAIP-2 network our x402 endpoints currently challenge on. Verified against
 * the live 402 responses: every paid route answers `eip155:84532` (Base Sepolia).
 * Mainnet rollout must change this constant in the same commit, so the dashboard
 * can never label testnet settlement as mainnet revenue.
 */
const X402_CHALLENGE_NETWORK = "eip155:84532";

const DEVIO_ADDRESS = NEW_DEVIO_ADDRESS;
const RECEIPT_REGISTRY = "0x76d10574bA10975fd3125d22c8d5E5Aa6F928344";

interface RevenuePayload {
  status: "success" | "error";
  timestamp: string;
  wallet: string;
  chain: string;
  ethBalance: string;
  /** null when ETH could not be priced — never a fabricated fallback. */
  ethBalanceUsd: number | null;
  usdcBalance: string;
  usdcBalanceUsd: number;
  dopplerFees: {
    devioClaimable: string;
    devioUsd: number;
    wethClaimable: string;
    wethUsd: number;
    share: string;
  } | null;
  x402Receipts: number;
  recentTransfers: Array<{
    amount: number;
    endpoint: string;
    blockNumber: number;
    txHash: string;
  }>;
  /** Funds held, not money earned. */
  treasury: {
    ethBalance: string;
    ethBalanceUsd: number | null;
    usdcBalance: string;
    usdcBalanceUsd: number;
    totalUsd: number | null;
  };
  /** Doppler fees earned but not yet claimed. */
  claimableFeesUsd: number;
  /** null until a payment is attributable to a paid endpoint. */
  customerRevenueUsd: null;
  customerRevenueStatus: "unavailable";
  priceSource: "coingecko" | "dexscreener" | "unavailable";
  x402ChallengeNetwork: string;
  x402ChallengeNetworkLabel: string;
  /**
   * @deprecated Treasury + unclaimed fees, kept for older consumers only.
   * Not revenue; the dashboard reads `treasury` and `customerRevenueUsd`.
   */
  estimatedTotalRevenueUsd: number | null;
}

async function rpcCall(method: string, params: any[]): Promise<any> {
  const resp = await fetch(RPC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const data = await resp.json();
  if (data.error) throw new Error(data.error.message);
  return data.result;
}

async function getEthBalance(): Promise<string> {
  return rpcCall("eth_getBalance", [FEE_RECIPIENT, "latest"]);
}

async function getTokenBalance(token: string): Promise<string> {
  // balanceOf(address) = 0x70a08231 + padded address
  const FEE_RECIPIENT = "0xf8f96d9801b27046c6fbf662ba3a3b4baa68de83";
  const data = `0x70a08231000000000000000000000000${FEE_RECIPIENT.slice(2).toLowerCase()}`;
  const hex = await rpcCall("eth_call", [
    { to: token, data },
    "latest",
  ]);
  return BigInt(hex).toString();
}

async function getReceiptCount(): Promise<number> {
  // receiptCount (public state var getter) = 0x7f038f3c
  const data = "0x7f038f3c";
  const hex = await rpcCall("eth_call", [
    { to: RECEIPT_REGISTRY, data },
    "latest",
  ]);
  return Number(BigInt(hex));
}

async function getDopplerFees(): Promise<RevenuePayload["dopplerFees"]> {
  try {
    const resp = await fetch(
      `${BANKR_API}/token-launches/${DEVIO_ADDRESS}/fees?days=30`,
      { signal: AbortSignal.timeout(15_000) },
    );
    if (!resp.ok) return null;
    const data = await resp.json();
    // The token record is the first (and only) entry
    const token = data.tokens?.[0] ?? data;
    const claimable = token?.claimable ?? {};
    const devioClaimable = claimable.token0 ?? "0";
    const wethClaimable = claimable.token1 ?? "0";
    const share = token?.share ?? "95.00%";

    // Estimate DEVIO value: fetch price from DexScreener
    let devioPrice = 0;
    let ethPrice = 0;
    try {
      const dexResp = await fetch(
        `https://api.dexscreener.com/latest/dex/pairs/base/${DEVIO_PAIR_ADDRESS}`,
        { signal: AbortSignal.timeout(10_000) },
      );
      const dexData = await dexResp.json();
      devioPrice = parseFloat(dexData.pair?.priceUsd ?? "0") || 0;
    } catch {
      /* DexScreener offline — skip price */
    }

    // ETH price from simple RPC or skip
    try {
      const coinGeckoResp = await fetch(
        "https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd",
        { signal: AbortSignal.timeout(10_000) },
      );
      const cgData = await coinGeckoResp.json();
      ethPrice = cgData.ethereum?.usd ?? 0;
    } catch {
      /* CG offline */
    }

    const devioNum = parseFloat(devioClaimable) || 0;
    const wethNum = parseFloat(wethClaimable) || 0;

    return {
      devioClaimable,
      devioUsd: devioNum * devioPrice,
      wethClaimable,
      wethUsd: wethNum * ethPrice,
      share,
    };
  } catch {
    return null;
  }
}

/**
 * ETH/USD from CoinGecko, or null. Deliberately returns null rather than a
 * hardcoded price: a stale number presented as a valuation is a lie with extra
 * steps, and it silently changes every USD figure derived from it.
 */
async function getEthPriceUsd(): Promise<number | null> {
  try {
    const resp = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd",
      { signal: AbortSignal.timeout(8_000), cache: "no-store" },
    );
    if (!resp.ok) return null;
    const data = await resp.json();
    const usd = Number(data?.ethereum?.usd);
    return Number.isFinite(usd) && usd > 0 ? usd : null;
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    const [ethHex, usdcHex, receiptCount, dopplerFees] = await Promise.all([
      getEthBalance(),
      getTokenBalance(USDC_ADDRESS),
      getReceiptCount(),
      getDopplerFees(),
    ]);

    const ethBalance = BigInt(ethHex).toString();
    const usdcBalance = BigInt(usdcHex).toString();

    // No fabricated fallback price: if no source answers, ETH is reported as
    // unpriced (null) instead of being valued at a stale hardcoded number.
    const ethPriceUsd = await getEthPriceUsd();

    const split = computeRevenue(
      {
        ethWei: ethBalance,
        usdcUnits: usdcBalance,
        ethPriceUsd,
        ethPriceSource: ethPriceUsd === null ? "unavailable" : "coingecko",
      },
      dopplerFees,
    );

    const payload: RevenuePayload = {
      status: "success",
      timestamp: new Date().toISOString(),
      wallet: FEE_RECIPIENT,
      chain: "Base",
      ethBalance: split.treasury.ethBalance,
      ethBalanceUsd: split.treasury.ethBalanceUsd,
      usdcBalance: split.treasury.usdcBalance,
      usdcBalanceUsd: split.treasury.usdcBalanceUsd,
      dopplerFees,
      x402Receipts: receiptCount,
      // Nothing is attributed here without a settlement we can point at.
      recentTransfers: [],
      treasury: split.treasury,
      claimableFeesUsd: split.claimableFeesUsd,
      customerRevenueUsd: split.customerRevenueUsd,
      customerRevenueStatus: split.customerRevenueStatus,
      priceSource: split.priceSource,
      x402ChallengeNetwork: X402_CHALLENGE_NETWORK,
      x402ChallengeNetworkLabel: chainLabel(X402_CHALLENGE_NETWORK),
      estimatedTotalRevenueUsd: split.treasuryAndFeesUsd,
    };

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (error: any) {
    console.error("Revenue API error:", error);
    return NextResponse.json(
      { status: "error", message: error.message || "Revenue unavailable" },
      { status: 500 },
    );
  }
}
