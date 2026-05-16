import { NextResponse } from "next/server";
import { ethers } from "ethers";

const FLYWHEEL_ADDRESS = process.env.DEVIO_FLYWHEEL_ADDRESS ?? null;
const BASE_RPC_URL = process.env.BASE_RPC_URL ?? null;

const FLYWHEEL_ABI = [
  "function getStats() external view returns (uint256 totalUsdcProcessed, uint256 totalDevioBurned, uint256 burnCount, uint256 burnPercentageBps, uint256 lastBurnTimestamp)",
];

export async function GET() {
  // Fallback response when contract is not yet deployed
  if (!FLYWHEEL_ADDRESS || !BASE_RPC_URL) {
    return NextResponse.json({
      totalUsdcProcessed: "0.00",
      totalDevioBurned: "0",
      burnCount: 0,
      burnPercentageBps: Number(process.env.BURN_PERCENTAGE_BPS ?? 1000),
      lastBurnTimestamp: null,
      contractAddress: FLYWHEEL_ADDRESS ?? null,
    });
  }

  try {
    const provider = new ethers.JsonRpcProvider(BASE_RPC_URL);
    const contract = new ethers.Contract(
      FLYWHEEL_ADDRESS,
      FLYWHEEL_ABI,
      provider,
    );

    const [
      totalUsdcProcessed,
      totalDevioBurned,
      burnCount,
      burnPercentageBps,
      lastBurnTimestamp,
    ] = await contract.getStats();

    // USDC has 6 decimals; DEVIO has 18 decimals
    const usdcFormatted = (Number(totalUsdcProcessed) / 1e6).toFixed(2);
    const devioFormatted = ethers.formatEther(totalDevioBurned);
    const lastTs = Number(lastBurnTimestamp);

    return NextResponse.json({
      totalUsdcProcessed: usdcFormatted,
      totalDevioBurned: devioFormatted,
      burnCount: Number(burnCount),
      burnPercentageBps: Number(burnPercentageBps),
      lastBurnTimestamp:
        lastTs > 0 ? new Date(lastTs * 1000).toISOString() : null,
      contractAddress: FLYWHEEL_ADDRESS,
    });
  } catch (error) {
    console.error("Flywheel stats error:", error);
    return NextResponse.json(
      { error: "Failed to fetch flywheel stats" },
      { status: 500 },
    );
  }
}
