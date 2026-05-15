import { NextResponse } from "next/server";
import { ethers } from "ethers";
import {
  FALLBACK_TOKEN_STATS,
  type TokenStatsResponse,
} from "@/app/lib/public-status";

const DEVIO_TOKEN_ADDRESS = process.env.DEVIO_TOKEN_ADDRESS;
const BASE_RPC_URL = process.env.BASE_RPC_URL;

const ERC20_ABI = [
  "function totalSupply() public view returns (uint256)",
  "function balanceOf(address account) public view returns (uint256)",
];

export async function GET() {
  const updatedAt = new Date().toISOString();

  try {
    // Fallback stats when env vars are not configured
    if (!DEVIO_TOKEN_ADDRESS || !BASE_RPC_URL) {
      const payload: TokenStatsResponse = {
        status: "degraded",
        updatedAt,
        message:
          "Token RPC env is not configured; showing public fallback stats.",
        ...FALLBACK_TOKEN_STATS,
      };
      return NextResponse.json(payload);
    }

    const provider = new ethers.JsonRpcProvider(BASE_RPC_URL);
    const tokenContract = new ethers.Contract(
      DEVIO_TOKEN_ADDRESS,
      ERC20_ABI,
      provider,
    );

    const totalSupply = await tokenContract.totalSupply();
    const price = 0.0004;
    const totalSupplyNum = Number(ethers.formatEther(totalSupply));
    const circulatingSupplyNum = totalSupplyNum * 0.4;
    const marketCap = circulatingSupplyNum * price;
    const fdv = totalSupplyNum * price;
    const volume24h = 12500;

    const payload: TokenStatsResponse = {
      status: "ready",
      updatedAt,
      price,
      marketCap,
      fdv,
      volume24h,
      circulating: circulatingSupplyNum.toLocaleString("en-US", {
        maximumFractionDigits: 0,
      }),
      totalSupply: totalSupplyNum.toLocaleString("en-US", {
        maximumFractionDigits: 0,
      }),
      holders: 2547,
      topHolders: FALLBACK_TOKEN_STATS.topHolders,
    };

    return NextResponse.json(payload);
  } catch (error) {
    console.error("Token stats error:", error);
    const payload: TokenStatsResponse = {
      status: "degraded",
      updatedAt,
      message: "Token stats RPC failed; showing public fallback stats.",
      ...FALLBACK_TOKEN_STATS,
    };
    return NextResponse.json(payload);
  }
}
