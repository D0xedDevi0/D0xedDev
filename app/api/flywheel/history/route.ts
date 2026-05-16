import { NextResponse } from "next/server";
import { ethers } from "ethers";

const FLYWHEEL_ADDRESS = process.env.DEVIO_FLYWHEEL_ADDRESS ?? null;
// BASESCAN_API_KEY is server-side only (not NEXT_PUBLIC_) to prevent key exposure
const BASESCAN_API_KEY = process.env.BASESCAN_API_KEY ?? "";

interface BurnLog {
  topics: string[];
  data: string;
  blockNumber: string;
  transactionHash: string;
  timeStamp: string;
}

export async function GET() {
  if (!FLYWHEEL_ADDRESS) {
    return NextResponse.json({ burns: [] });
  }

  try {
    const topic0 = ethers.id("FlywheelBurn(address,uint256,uint256,uint256)");
    const url =
      `https://api.basescan.org/api?module=logs&action=getLogs` +
      `&address=${FLYWHEEL_ADDRESS}&topic0=${topic0}` +
      `&page=1&offset=20&sort=desc&apikey=${BASESCAN_API_KEY}`;

    const res = await fetch(url, { next: { revalidate: 30 } });
    const data = await res.json();

    if (data.status !== "1" || !Array.isArray(data.result)) {
      return NextResponse.json({ burns: [] });
    }

    const burns = data.result.map((log: BurnLog) => {
      const payer = "0x" + log.topics[1].slice(26);
      const decoded = ethers.AbiCoder.defaultAbiCoder().decode(
        ["uint256", "uint256", "uint256"],
        log.data,
      );
      const usdcAmount = (Number(decoded[0]) / 1e6).toFixed(6);
      const devioBurned = parseFloat(
        ethers.formatEther(decoded[1]),
      ).toLocaleString();
      const totalBurned = parseFloat(
        ethers.formatEther(decoded[2]),
      ).toLocaleString();
      // Basescan returns timestamps as decimal strings
      const tsNum = parseInt(log.timeStamp, 10);
      return {
        payer,
        usdcAmount,
        devioBurned,
        totalBurned,
        blockNumber: parseInt(log.blockNumber, 16),
        txHash: log.transactionHash,
        timestamp: tsNum > 0 ? new Date(tsNum * 1000).toISOString() : null,
      };
    });

    return NextResponse.json({ burns });
  } catch (error) {
    console.error("Flywheel history error:", error);
    return NextResponse.json({ burns: [] });
  }
}
