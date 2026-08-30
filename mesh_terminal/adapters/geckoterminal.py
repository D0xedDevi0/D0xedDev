"""GeckoTerminal adapter — secondary Base market data source (resilience layer).

The terminal previously relied on DexScreener as its ONLY market-data source.
If DexScreener rate-limits or drops a ticker, the whole signal pipeline + MTM
dies silently. GeckoTerminal (api.geckoterminal.com, keyless) gives us a real
fallback AND a second, independent price view for cross-checking.

Covers:
  • token detail by address  ->  TokenSignal (price/mc/liq/vol)
  • token pools by address   ->  canonical pool selection
  • search by ticker         ->  resolves a mention to a Base token
"""
from __future__ import annotations

import json
import time
import urllib.request
import urllib.parse

from ..schema import BusEvent, TokenSignal

UA = {"User-Agent": "Mozilla/5.0 (mesh-terminal/0.2 gecko-fallback)"}
BASE_NET = "base"
API = "https://api.geckoterminal.com/api/v2"
_sleep = 0.4  # polite rate-limit spacing (free tier)


def _get(url: str) -> dict | None:
    try:
        time.sleep(_sleep)
        req = urllib.request.Request(url, headers=UA)
        return json.load(urllib.request.urlopen(req, timeout=12))
    except Exception:
        return None


def _canonical_pool(pools: list) -> dict | None:
    """Pick the highest-reserve pool as canonical (like DexScreener logic)."""
    if not pools:
        return None
    def liq(p):
        try:
            return float(p.get("attributes", {}).get("reserve_in_usd") or 0)
        except Exception:
            return 0.0
    return max(pools, key=liq)


def _pool_to_signal(pool: dict, address: str | None = None) -> TokenSignal | None:
    a = pool.get("attributes", {})
    name = a.get("name", "")
    # name is like "VEIL / WETH" -> symbol is the base token (first part)
    symbol = name.split("/")[0].strip() if name else "?"
    px = a.get("token_price_usd") or a.get("base_token_price_usd")
    return TokenSignal(
        token=symbol,
        chain="base",
        address=address,
        sources={"geckoterminal"},
        price_usd=float(px) if px and float(px) > 0 else None,
        market_cap=float(a["market_cap_usd"]) if a.get("market_cap_usd") else None,
        liquidity_usd=float(a["reserve_in_usd"]) if a.get("reserve_in_usd") else None,
        vol24h=float(a.get("volume_usd", {}).get("h24")) if a.get("volume_usd") else None,
    )


def fetch_token(address: str) -> TokenSignal | None:
    """Fetch token detail + canonical pool by address."""
    d = _get(f"{API}/networks/{BASE_NET}/tokens/{address}")
    if d is None or "data" not in d:
        return None
    tok = d["data"]
    attrs = tok.get("attributes", {})
    sym = attrs.get("symbol") or "?"
    return TokenSignal(
        token=sym, chain="base", address=address,
        sources={"geckoterminal"},
        price_usd=float(attrs["price_usd"]) if attrs.get("price_usd") and float(attrs["price_usd"]) > 0 else None,
        market_cap=float(attrs["market_cap_usd"]) if attrs.get("market_cap_usd") else None,
        liquidity_usd=float(attrs["total_reserve_in_usd"]) if attrs.get("total_reserve_in_usd") else None,
        vol24h=float(attrs.get("volume_usd", {}).get("h24")) if (attrs.get("volume_usd", {}).get("h24")) else None,
    )


def search(ticker: str) -> TokenSignal | None:
    """Resolve a ticker to a Base token via GeckoTerminal pool search."""
    q = urllib.parse.quote(ticker)
    d = _get(f"{API}/search/pools?query={q}&network={BASE_NET}")
    if d is None or "data" not in d:
        return None
    pools = [p for p in d.get("data", []) if p.get("type") == "pool"]
    if not pools:
        return None
    pool = _canonical_pool(pools)
    if pool is None:
        return None
    # base token id sits in relationships.base_token.data.id ("base_0xADDR")
    rid = pool.get("relationships", {}).get("base_token", {}).get("data", {}).get("id", "")
    addr = rid.replace("base_", "") if rid else None
    return _pool_to_signal(pool, addr)


class GeckoAdapter:
    """Poll GeckoTerminal as a secondary source; used for fallback + cross-check."""

    def __init__(self, bus, watchlist: dict[str, str] | None = None):
        self.bus = bus
        self.watchlist = watchlist or {}

    def poll(self) -> list[TokenSignal]:
        out = []
        for addr in self.watchlist:
            sig = fetch_token(addr)
            if sig is None:
                continue
            out.append(sig)
            self.bus.publish(BusEvent(
                "ingest", "gecko",
                f"${sig.token} px ${sig.price_usd:.6f} · mc ${sig.market_cap:,.0f} (secondary source)",
            ))
        return out
