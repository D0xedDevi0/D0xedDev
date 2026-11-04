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
    d = _fetch_raw(address)
    if d and isinstance(d.get("pairs"), list):
        pairs = [p for p in d.get("pairs", []) if p.get("chainId") == "base"]
        if pairs:
            return _signal_from_pairs(pairs, address)
    # fallback: GeckoTerminal (secondary, resilient source)
    from .geckoterminal import fetch_token as gecko_fetch
    g = gecko_fetch(address)
    if g is not None:
        g.sources = {"geckoterminal-fallback"}
    return g


def fetch_pair_list(address: str) -> list[dict]:
    """Return ALL raw Base pairs for a token (not just the top one).

    This is what powers true-depth + momentum analysis. Empty list on failure.
    """
    d = _fetch_raw(address)
    if not d or not isinstance(d.get("pairs"), list):
        return []
    return [p for p in d.get("pairs", []) if p.get("chainId") == "base"]


def _fetch_raw(address: str) -> dict | None:
    url = f"https://api.dexscreener.com/latest/dex/tokens/{address}"
    try:
        req = urllib.request.Request(url, headers=UA)
        return json.load(urllib.request.urlopen(req, timeout=10))
    except Exception:
        return None


def enrich_indicators(sig: TokenSignal) -> TokenSignal:
    """Attach true-depth, momentum, and confidence to a Base signal in place.

    Uses the FULL pair list from DexScreener. Best-effort: if the pair fetch
    fails or returns nothing, the signal keeps whatever it already had.
    """
    if sig.chain != "base" or not sig.address:
        return sig
    pairs = fetch_pair_list(sig.address)
    # ── stale-address self-heal (perceptive-precision): if the stored address
    #    resolves to NO Base pairs but the ticker has a live pair, re-point the
    #    signal at the real address and fetch fresh. Prevents routing a token
    #    through a dead/poisoned address.
    if not pairs and sig.token:
        try:
            from .resolver import resolve_base
            live = resolve_base(sig.token)
            if live and live.address and live.address.lower() != sig.address.lower():
                sig.address = live.address
                sig.sources |= {"resolver-fix"}
                pairs = fetch_pair_list(sig.address)
        except Exception:
            pairs = []
    if not pairs:
        return sig
    from ..indicators import aggregate_depth, momentum_profile, confidence
    from ..schema import TokenSignal as _TS
    depth = aggregate_depth(pairs)
    mom = momentum_profile(pairs)
    # price cross-source alignment: recompute cheaply from the fresh pair set
    px = next((p.get("priceUsd") for p in pairs if p.get("priceUsd")), None)
    sig.total_liq_usd = depth["total_liquidity_usd"]
    sig.top_dominance = depth["top_dominance"]
    sig.num_pools = depth["num_pools"]
    sig.venue_count = depth["venue_count"]
    sig.momentum_score = mom.get("momentum_score")
    sig.regime = mom.get("regime", "")
    # override single-pair liq with true aggregate depth when it's richer
    if depth["total_liquidity_usd"] > (sig.liquidity_usd or 0):
        sig.liquidity_usd = depth["total_liquidity_usd"]
    cross_ok = _cross_check_aligned(sig)
    conf = confidence(depth, mom, n_sources=len(sig.sources), fresh=True,
                      cross_check_ok=cross_ok)
    sig.confidence = conf["confidence"]
    sig.confidence_level = conf["level"]
    return sig


def _cross_check_aligned(sig) -> bool:
    """Cheap alignment probe: if we've fetched pairs, check the top pair vs
    the fused price. Full DS-vs-Gecko divergence runs in the poll loop; this is
    a lighter local sanity check for the confidence gate."""
    from .multichain import cross_check_price_base
    try:
        cc = cross_check_price_base(sig.address)
        return cc.get("flag") in (None, "OK", "INSUFFICIENT-DATA")
    except Exception:
        return True


def _signal_from_pairs(pairs: list[dict], address: str) -> TokenSignal:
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
            price = f"${sig.price_usd:.8f}" if sig.price_usd is not None else "N/A"
            liquidity = f"${sig.liquidity_usd:,.0f}" if sig.liquidity_usd is not None else "N/A"
            volume = f"${sig.vol24h:,.0f}" if sig.vol24h is not None else "N/A"
            self.bus.publish(BusEvent(
                "ingest", "dexscreener",
                f"${sig.token} px {price} · liq {liquidity} · vol24h {volume}",
            ))
        return out
