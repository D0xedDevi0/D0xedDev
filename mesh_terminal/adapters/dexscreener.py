"""DexScreener adapter — live Base token market data → TokenSignal."""
from __future__ import annotations

import json
import urllib.request

from ..schema import BusEvent, TokenSignal

UA = {"User-Agent": "Mozilla/5.0 (mesh-terminal/0.1)"}

WATCHLIST_DEFAULT = {
    "0x112fD9bB2f09777CfcaDeFeD92B3935568F20BA3": "DEVIO",
    "0x9a26F5433671751C3276a065f57e5a02D2817973": "KEYCAT",
    "0x797f214a2CD64a4963A91Fa21c8C55Ec3EBa4714": "SIBYL",
    "0xAB3f23c2ABcB4E12Cc8B593C218A7ba64Ed17Ba3": "CRED",
}


def fetch_token(address: str) -> TokenSignal | None:
    """Fetch latest DexScreener pair data for a Base token address.

    Falls back to GeckoTerminal when DexScreener rate-limits or drops the pair,
    so mark-to-market keeps working during a DexScreener outage.
    """
    url = f"https://api.dexscreener.com/latest/dex/tokens/{address}"
    try:
        req = urllib.request.Request(url, headers=UA)
        d = json.load(urllib.request.urlopen(req, timeout=10))
    except Exception:
        d = None
    if d and isinstance(d.get("pairs"), list):
        pairs = [p for p in d.get("pairs", []) if p.get("chainId") == "base"]
        if pairs:
            p = max(pairs, key=lambda x: (x.get("liquidity") or {}).get("usd", 0))
            base = p.get("baseToken", {})
            # execution venue: MeshExecutor = Aerodrome CL only; Bankr aggregator = Uniswap V3 (+Aerodrome).
            # Classify so the mesh knows which path can actually fill this token.
            aerodrome_cl = [x for x in pairs if (x.get("dexId") == "aerodrome" and (x.get("liquidity") or {}).get("usd", 0) > 1000)]
            uniswap = [x for x in pairs if (x.get("dexId") in ("uniswap", "uniswapv3") and (x.get("liquidity") or {}).get("usd", 0) > 1000)]
            exec_venue = ""
            if aerodrome_cl:
                exec_venue = "aerodrome-cl"   # MeshExecutor (immutable contract) can fill
            elif uniswap:
                exec_venue = "uniswap-v3"     # Bankr aggregator can fill (Uniswap depth)
            else:
                exec_venue = "low-liq"        # no routable depth yet
            return TokenSignal(
                token=base.get("symbol", "?"),
                chain="base",
                address=address,
                sources={"dexscreener"},
                price_usd=float(p.get("priceUsd") or 0) or None,
                market_cap=p.get("marketCap"),
                liquidity_usd=(p.get("liquidity") or {}).get("usd"),
                vol24h=(p.get("volume") or {}).get("h24"),
                exec_venue=exec_venue,
                top_dex=p.get("dexId", ""),
            )
    # fallback: GeckoTerminal (secondary, resilient source)
    from .geckoterminal import fetch_token as gecko_fetch
    g = gecko_fetch(address)
    if g is not None:
        g.sources = {"geckoterminal-fallback"}
    return g


class DexScreenerAdapter:
    """Poll a watchlist of Base addresses; emit signals + bus events."""

    def __init__(self, bus, watchlist: dict[str, str]):
        self.bus = bus
        self.watchlist = watchlist  # address -> nickname/hint

    def poll(self) -> list[TokenSignal]:
        out = []
        for addr in self.watchlist:
            sig = fetch_token(addr)
            if sig is None:
                self.bus.publish(BusEvent("ingest", "dexscreener", f"{addr[:10]}… no pair (skipped)", ))
                continue
            out.append(sig)
            self.bus.publish(BusEvent(
                "ingest", "dexscreener",
                f"${sig.token} px ${sig.price_usd:.8f} · liq ${sig.liquidity_usd:,.0f} · vol24h ${sig.vol24h or 0:,.0f}",
            ))
        return out
