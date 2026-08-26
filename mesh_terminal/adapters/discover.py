"""Trending Base discovery — pull latest token profiles, filter to Base chain.

Auto-expands the watchlist with fresh Base launches so we don't only watch
a hand-seeded list.
"""
from __future__ import annotations

import json
import urllib.request

from .resolver import resolve_base

UA = {"User-Agent": "Mozilla/5.0 (mesh-terminal/0.1)"}


def fetch_base_profiles(limit: int = 20) -> list[dict]:
    url = "https://api.dexscreener.com/token-profiles/latest/v1"
    try:
        req = urllib.request.Request(url, headers=UA)
        d = json.load(urllib.request.urlopen(req, timeout=10))
    except Exception:
        return []
    base = [p for p in d if p.get("chainId") == "base"]
    return base[:limit]


class TrendingDiscovery:
    def __init__(self, bus):
        self.bus = bus

    def discover(self, max_resolve: int = 10) -> list:
        """Discover fresh Base profiles, resolve market data, emit events."""
        from ..schema import TokenSignal, BusEvent
        out = []
        profiles = fetch_base_profiles()
        seen = 0
        for prof in profiles:
            addr = prof.get("tokenAddress")
            if not addr or seen >= max_resolve:
                continue
            sig = resolve_base(addr[:10]) if len(addr) > 12 else None
            # resolve_base takes a ticker; better to hit address directly
            if sig is None:
                sig = _resolve_by_address(addr)
            if sig is None:
                continue
            seen += 1
            out.append(sig)
            self.bus.publish(BusEvent(
                "ingest", "trending",
                f"${sig.token} fresh Base profile · liq ${sig.liquidity_usd:,.0f} · {addr[:8]}…",
            ))
        return out


def _resolve_by_address(address: str):
    """Fetch market data for a specific address (chain-agnostic, keep base)."""
    from ..schema import TokenSignal
    url = f"https://api.dexscreener.com/latest/dex/tokens/{address}"
    try:
        req = urllib.request.Request(url, headers=UA)
        d = json.load(urllib.request.urlopen(req, timeout=10))
    except Exception:
        return None
    pairs = [p for p in d.get("pairs", []) if p.get("chainId") == "base"]
    if not pairs:
        return None
    p = max(pairs, key=lambda x: (x.get("liquidity") or {}).get("usd", 0))
    base = p.get("baseToken", {})
    return TokenSignal(
        token=base.get("symbol", "?"), chain="base", address=address,
        sources={"trending"},
        price_usd=float(p.get("priceUsd") or 0) or None,
        market_cap=p.get("marketCap"),
        liquidity_usd=(p.get("liquidity") or {}).get("usd"),
        vol24h=(p.get("volume") or {}).get("h24"),
    )
