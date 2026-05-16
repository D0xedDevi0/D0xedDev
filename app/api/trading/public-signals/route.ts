import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { resolve } from "path";
import {
  FALLBACK_TRADING_SIGNAL_INTEL,
  normalizeTradingSignalIntel,
  type TradingSignalsResponse,
} from "@/app/lib/public-status";

const SIGNALS_LOG_PATH = resolve(
  process.cwd(),
  "skills/trading-engine/data/signals-log.json",
);

export async function GET() {
  const updatedAt = new Date().toISOString();

  try {
    const raw = await readFile(SIGNALS_LOG_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    const data = normalizeTradingSignalIntel({
      timestamp: updatedAt,
      signals: Array.isArray(parsed?.signals) ? parsed.signals : [],
      maxLossEth: Number(process.env.TRADING_DAILY_LOSS_LIMIT_ETH ?? 0.05),
      maxSlippageBps: Number(process.env.TRADING_MAX_SLIPPAGE_BPS ?? 500),
      maxOpenPositions: Number(process.env.MAX_OPEN_POSITIONS ?? 3),
    });

    const payload: TradingSignalsResponse = {
      status: data.signals.length > 0 ? "ready" : "degraded",
      updatedAt,
      ...(data.signals.length > 0
        ? {}
        : {
            message:
              "No scanner signals are available yet; showing paper-mode fallback.",
          }),
      data: data.signals.length > 0 ? data : FALLBACK_TRADING_SIGNAL_INTEL,
      source: data.signals.length > 0 ? "local" : "fallback",
    };

    return NextResponse.json(payload);
  } catch {
    const payload: TradingSignalsResponse = {
      status: "degraded",
      updatedAt,
      message:
        "Trading signal log is not available yet; showing paper-mode fallback.",
      data: FALLBACK_TRADING_SIGNAL_INTEL,
      source: "fallback",
    };
    return NextResponse.json(payload);
  }
}
