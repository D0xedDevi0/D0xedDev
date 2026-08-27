"""Ticker resolver — turns a mention ticker into a real Base pair (DexScreener search).

This is the fusion glue: a token that appears in X mentions AND has live Base
market data gains a second source, which is what lets the signal engine ARM.
"""
from __future__ import annotations

import json
import urllib.request

from ..schema import BusEvent, TokenSignal

UA = {"User-Agent": "Mozilla/5.0 (mesh-terminal/0.1)"}


def _search(ticker: str) -> list[dict]:
    url = f"https://api.dexscreener.com/latest/dex/search?q={urllib.request.quote(ticker)}"
    try:
        req = urllib.request.Request(url, headers=UA)
        d = json.load(urllib.request.urlopen(req, timeout=10))
    except Exception:
        return []
    return d.get("pairs", [])


def resolve_base(ticker: str) -> TokenSignal | None:
    """Find the best Base-chain pair for a ticker. DexScreener first, GeckoTerminal fallback.

    If DexScreener returns nothing (rate-limit, no pair, ticker miss) we fall
    through to GeckoTerminal so a mention can still resolve to real market data.
    """
    pairs = [p for p in _search(ticker) if p.get("chainId") == "base"]
    if pairs:
        p = max(pairs, key=lambda x: (x.get("liquidity") or {}).get("usd", 0))
        base = p.get("baseToken", {})
        return TokenSignal(
            token=base.get("symbol", ticker.upper()),
            chain="base",
            address=base.get("address"),
            sources={"dexscreener"},
            price_usd=float(p.get("priceUsd") or 0) or None,
            market_cap=p.get("marketCap"),
            liquidity_usd=(p.get("liquidity") or {}).get("usd"),
            vol24h=(p.get("volume") or {}).get("h24"),
        )
    # fallback: GeckoTerminal secondary source
    from .geckoterminal import search as gecko_search
    g = gecko_search(ticker)
    if g is not None:
        g.sources = {"geckoterminal-fallback"}
    return g


class Resolver:
    def __init__(self, bus, min_mentions: int = 1, max_resolve: int = 12):
        self.bus = bus
        self.min_mentions = min_mentions
        self.max_resolve = max_resolve

    def resolve(self, tickers: list[str]) -> list[TokenSignal]:
        """Resolve each mention ticker to Base market data; emit fusion receipts."""
        out = []
        for tk in tickers[: self.max_resolve]:
            sig = resolve_base(tk)
            if sig is None:
                continue
            out.append(sig)
            self.bus.publish(BusEvent(
                "correlate", "resolver",
                f"${tk} → base pair {sig.address[:8]}… liq ${sig.liquidity_usd:,.0f} (fused xcli+dexscreener)",
            ))
        return out
