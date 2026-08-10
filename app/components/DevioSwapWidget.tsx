"use client";

import { useEffect, useState } from "react";
import {
  DevioPanel,
  DevioEyebrow,
  DevioAction,
} from "@/app/components/DevioPrimitives";
import {
  NEW_DEVIO_ADDRESS,
  DEVIO_PAIR_ADDRESS,
  DEVIO_LINKS,
} from "@/app/lib/devio-registry";

function fmtPrice(price: number): string {
  if (price <= 0) return "—";
  if (price < 0.000001) return price.toExponential(2);
  if (price < 0.001) return price.toFixed(8);
  return price.toFixed(6);
}

export default function DevioSwapWidget() {
  const [price, setPrice] = useState<number | null>(null);
  const [change24h, setChange24h] = useState<number | null>(null);
  const [volume24h, setVolume24h] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    async function fetchPrice() {
      try {
        const res = await fetch(
          `https://api.dexscreener.com/latest/dex/pairs/base/${DEVIO_PAIR_ADDRESS}`,
        );
        const json = await res.json();
        if (!alive) return;
        const pair = json.pair;
        setPrice(parseFloat(pair?.priceUsd ?? "0") || null);
        setChange24h(
          pair?.priceChange?.h24 != null ? parseFloat(pair.priceChange.h24) : null,
        );
        setVolume24h(
          pair?.volume?.h24 != null ? parseFloat(pair.volume.h24) : null,
        );
      } catch {
        /* DexScreener unavailable */
      }
      setLoading(false);
    }
    fetchPrice();
    const interval = setInterval(fetchPrice, 30_000);
    return () => { alive = false; clearInterval(interval); };
  }, []);

  const changeLabel =
    change24h != null && !isNaN(change24h)
      ? `${change24h >= 0 ? "+" : ""}${change24h.toFixed(2)}%`
      : null;
  const changeColor =
    change24h != null && change24h >= 0 ? "text-emerald-400" : "text-red-400";

  return (
    <DevioPanel tone="hot">
      <div className="flex flex-col gap-4">
        <DevioEyebrow dotTone="orange">🟦 BUY DEVIO</DevioEyebrow>

        {/* Price Display */}
        <div className="flex items-baseline gap-3">
          <span className="text-4xl font-black tracking-[-0.04em] text-white">
            {loading ? (
              <span className="inline-block h-8 w-32 animate-pulse rounded bg-white/10" />
            ) : (
              `$${fmtPrice(price ?? 0)}`
            )}
          </span>
          {changeLabel && (
            <span className={`text-sm font-bold font-doto ${changeColor}`}>
              {changeLabel}
            </span>
          )}
        </div>

        {volume24h != null && volume24h > 0 && (
          <p className="text-xs text-white/40 font-doto uppercase tracking-wider">
            24h volume: ${volume24h.toLocaleString("en-US")}
          </p>
        )}

        {/* Swap Links */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <a
            href={DEVIO_LINKS.uniswap}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 rounded-xl border border-pink-400/30 bg-pink-950/[0.2] px-4 py-3 text-sm font-bold text-pink-200 transition hover:border-pink-400/55 hover:bg-pink-950/[0.35] font-doto uppercase tracking-wider"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
            </svg>
            Uniswap
          </a>
          <a
            href={DEVIO_LINKS.aerodrome}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 rounded-xl border border-base-blue/40 bg-base-blue/[0.1] px-4 py-3 text-sm font-bold text-base-blue-light transition hover:border-base-blue/65 hover:bg-base-blue/[0.2] font-doto uppercase tracking-wider"
          >
            🛫 Aerodrome
          </a>
          <a
            href={DEVIO_LINKS.dexScreener}
            target="_blank"
            rel="noopener noreferrer"
            className="col-span-2 flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm font-bold text-white/60 transition hover:border-white/25 hover:bg-white/[0.08] font-doto uppercase tracking-wider sm:col-span-1"
          >
            📊 DexScreener
          </a>
        </div>

        {/* Info strip */}
        <div className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2">
          <span className="text-[10px] uppercase tracking-[0.2em] text-white/30 font-doto">
            Doppler Pool · 0.7% fee · 95% creator share
          </span>
          <code className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] text-white/35 font-mono">
            {NEW_DEVIO_ADDRESS.slice(0, 6)}…
          </code>
        </div>
      </div>
    </DevioPanel>
  );
}
