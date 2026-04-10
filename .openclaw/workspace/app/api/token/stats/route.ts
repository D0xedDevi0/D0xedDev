import { NextResponse } from "next/server";
import { ethers } from "ethers";

const DEVIO_TOKEN_ADDRESS = process.env.DEVIO_TOKEN_ADDRESS;
const BASE_RPC_URL = process.env.BASE_RPC_URL;

const ERC20_ABI = [
  "function totalSupply() public view returns (uint256)",
  "function balanceOf(address account) public view returns (uint256)",
];

export async function GET() {
  try {
    // Fallback stats when env vars are not configured
    if (!DEVIO_TOKEN_ADDRESS || !BASE_RPC_URL) {
      return NextResponse.json({
        price: 0.0004,
        marketCap: 160000,
        fdv: 400000,
        volume24h: 12500,
        circulating: "400,000,000",
        totalSupply: "1,000,000,000",
        holders: 2547,
        topHolders: [
          {
            address: "0x23129c047200000000000000000000000000dead",
            balance: "100,000,000",
            percentage: 10,
          },
          {
            address: "0xUniswapPool000000000000000000000000pool",
            balance: "100,000,000",
            percentage: 10,
          },
        ],
      });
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

    return NextResponse.json({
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
      topHolders: [
        {
          address: "0x23129c047200000000000000000000000000dead",
          balance: "100,000,000",
          percentage: 10,
        },
        {
          address: "0xUniswapPool000000000000000000000000pool",
          balance: "100,000,000",
          percentage: 10,
        },
      ],
    });
  } catch (error) {
    console.error("Token stats error:", error);
    return NextResponse.json(
      { error: "Failed to fetch stats" },
      { status: 500 },
    );
  }
}
