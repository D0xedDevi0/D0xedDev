import { NextResponse } from "next/server";
import { ethers } from "ethers";
import { normalizeTokenStatsResponse } from "@/app/lib/public-status";

const DEVIO_TOKEN_ADDRESS = process.env.DEVIO_TOKEN_ADDRESS;
const BASE_RPC_URL = process.env.BASE_RPC_URL;

const ERC20_ABI = [
  "function totalSupply() public view returns (uint256)",
  "function balanceOf(address account) public view returns (uint256)",
];

export async function GET() {
  const updatedAt = new Date().toISOString();

  try {
    if (!DEVIO_TOKEN_ADDRESS || !BASE_RPC_URL) {
      const payload = normalizeTokenStatsResponse(
        null,
        updatedAt,
        "Token RPC env is not configured; showing public fallback stats.",
      );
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

    const payload = normalizeTokenStatsResponse(
      {
        status: "ready",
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
        topHolders: [],
      },
      updatedAt,
    );

    return NextResponse.json(payload);
  } catch (error) {
    console.error("Token stats error:", error);
    const payload = normalizeTokenStatsResponse(
      null,
      updatedAt,
      "Token stats RPC failed; showing public fallback stats.",
    );
    return NextResponse.json(payload);
  }
}
