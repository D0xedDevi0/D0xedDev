"""Multi-chain market data — Solana via GeckoTerminal, Algorand via Vestige.

Extends the aggregator beyond Base:
  • Solana: GeckoTerminal keyless API (networks/solana) — same shape as Base,
    so the gecko adapter's helpers are reused with a network parameter.
  • Algorand: Vestige (api.vestigelabs.org, keyless) — asset search + price.
    Vestige asset ids are numeric Algorand ASAs.

All stdlib, all keyless, all free.
"""
from __future__ import annotations

import json
import time
import urllib.parse
import urllib.request

from ..schema import TokenSignal
from .geckoterminal import UA as _GUA

UA = {"User-Agent": "mesh-terminal/0.3 multichain"}
GECKO_API = "https://api.geckoterminal.com/api/v2"
VESTIGE_API = "https://api.vestigelabs.org"


def _get_json(url: str, timeout: int = 12, headers: dict | None = None) -> dict | None:
    try:
        h = dict(headers or UA)
        req = urllib.request.Request(url, headers=h)
        return json.load(urllib.request.urlopen(req, timeout=timeout))
    except Exception:
        return None


# ── Solana ────────────────────────────────────────────────────────────────

def solana_new_pools(limit: int = 20, page: int = 1) -> list[TokenSignal]:
    """Freshest Solana pools via GeckoTerminal."""
    d = _get_json(f"{GECKO_API}/networks/solana/new_pools?page={page}")
    out = []
    for pool in (d or {}).get("data", [])[:limit]:
        rel = pool.get("relationships", {})
        mint = rel.get("base_token", {}).get("data", {}).get("id", "")
        if mint.lower().startswith("solana_"):
            mint = mint[7:]
        if not mint:
            continue
        a = pool.get("attributes", {})
        name = a.get("name", "")
        symbol = name.split("/")[0].strip() if name else "?"
        px = a.get("base_token_price_usd")
        reserve = a.get("reserve_in_usd")
        vol = (a.get("volume_usd") or {}).get("h24")
        out.append(TokenSignal(
            token=symbol, chain="solana", address=mint,
            sources={"gecko-solana"},
            price_usd=float(px) if px and float(px) > 0 else None,
            liquidity_usd=float(reserve) if reserve else None,
            vol24h=float(vol) if vol else None,
        ))
    return out


def solana_token(mint: str) -> TokenSignal | None:
    """Solana token detail via GeckoTerminal."""
    d = _get_json(f"{GECKO_API}/networks/solana/tokens/{mint}")
    if not d or "data" not in d:
        return None
    a = d["data"].get("attributes", {})
    vol = (a.get("volume_usd") or {}).get("h24")
    return TokenSignal(
        token=a.get("symbol") or "?", chain="solana", address=mint,
        sources={"gecko-solana"},
        price_usd=float(a["price_usd"]) if a.get("price_usd") and float(a["price_usd"]) > 0 else None,
        liquidity_usd=float(a["total_reserve_in_usd"]) if a.get("total_reserve_in_usd") else None,
        vol24h=float(vol) if vol else None,
    )


# ── Algorand ──────────────────────────────────────────────────────────────

def _vestige_asset_to_signal(asset: dict) -> TokenSignal:
    return TokenSignal(
        token=asset.get("ticker") or asset.get("name", "?")[:10],
        chain="algorand",
        address=str(asset.get("id")),
        sources={"vestige"},
        price_usd=asset.get("price") or None,
        liquidity_usd=asset.get("tvl") or None,
        vol24h=asset.get("volume1d") or None,
    )


def algorand_search(query: str, limit: int = 5) -> list[TokenSignal]:
    """Search Algorand assets by ticker/name via Vestige.

    NOTE: search is fuzzy (querying "USDC" can surface impostor tokens).
    Callers should verify the asset id for known assets (real USDC = 31566704).
    """
    q = urllib.parse.quote(query)
    d = _get_json(f"{VESTIGE_API}/assets/search?query={q}", timeout=10)
    if not d or "results" not in d:
        return []
    out = []
    for asset in d.get("results", [])[:limit]:
        # skip zero-data LP artifacts and testnet entries
        if not asset.get("ticker") or asset.get("network_id") != 0:
            continue
        out.append(_vestige_asset_to_signal(asset))
    return out


def algorand_trending(limit: int = 10) -> list[TokenSignal]:
    """Algorand assets ranked by TVL via Vestige /assets/list (keyless).

    Sorted server-side: /assets/list?limit=N&order_by=tvl&order_dir=desc
    """
    d = _get_json(
        f"{VESTIGE_API}/assets/list?limit={max(limit * 3, 30)}&order_by=tvl&order_dir=desc",
        timeout=15,
    )
    if not d or "results" not in d:
        return []
    out = []
    for asset in d.get("results", []):
        if asset.get("network_id") != 0:
            continue
        liq = asset.get("tvl") or 0
        if liq < 5_000:
            continue
        out.append(_vestige_asset_to_signal(asset))
        if len(out) >= limit:
            break
    return out


# ── Multi-chain risk scoring ─────────────────────────────────────────────

# Chain-aware floors: Solana memecoins routinely trade with less liq than
# Base blue-chips; Algorand is thinner overall. These are DISCOVERY floors —
# the live-exec gate (MIN_LIQ_USD_LIVE on Base policy) stays separate.
DISCOVERY_MIN_LIQ = {
    "base": 2_000.0,
    "solana": 1_500.0,
    "algorand": 1_000.0,
}


def multichain_risk(sig: TokenSignal) -> list[str]:
    """Chain-aware risk flags. Returns list of flags (empty = clean-ish).

    Cross-source validation principle: a token seen by ONE source with
    extreme metrics is suspect; corroboration lowers risk.
    """
    flags: list[str] = []
    now = time.time()

    # 1. thin liquidity relative to chain floor
    floor = DISCOVERY_MIN_LIQ.get(sig.chain, 2_000.0)
    if sig.liquidity_usd is not None and sig.liquidity_usd < floor * 0.5:
        flags.append("THIN-LIQ")

    # 2. volume/liquidity turnover extremes (wash-trading proxy)
    if sig.vol24h and sig.liquidity_usd and sig.liquidity_usd > 0:
        ratio = sig.vol24h / sig.liquidity_usd
        if ratio > 50:
            flags.append("WASH-SIGNAL")

    # 3. single-source opacity: only one adapter saw this token AND it has
    #    extreme price (memecoin dust price with zero corroboration)
    if len(sig.sources) == 1 and sig.price_usd and sig.price_usd < 1e-9:
        flags.append("UNVERIFIED-DUST")

    # 4. fresh-pool trap heuristic: tiny liq + high recent volume
    if sig.liquidity_usd and sig.vol24h and sig.liquidity_usd < floor:
        if sig.vol24h > sig.liquidity_usd * 5:
            flags.append("HOT-THIN-POOL")

    return flags


# ── Vol-velocity (buy-pressure momentum) ─────────────────────────────────

def gecko_pool_transactions(network: str, pool_address: str) -> dict | None:
    """Fetch a Gecko pool's transaction counts (m5 buys/sells)."""
    d = _get_json(f"{GECKO_API}/networks/{network}/pools/{pool_address}")
    if not d or "data" not in d:
        return None
    return d["data"].get("attributes", {}).get("transactions")


def velocity_from_transactions(tx: dict | None) -> dict | None:
    """Compute buy-pressure velocity from Gecko transaction counts.

    Returns {velocity: 0-100, buy_ratio_m5, bias} or None if data missing.
    velocity 50 = neutral; >50 buy-dominant; <50 sell-dominant.
    """
    if not tx:
        return None
    m5 = tx.get("m5") or {}
    buys, sells = m5.get("buys", 0), m5.get("sells", 0)
    total = buys + sells
    if total < 5:
        return None  # not enough flow to mean anything
    ratio = buys / total
    return {
        "velocity": round(ratio * 100, 1),
        "buy_ratio_m5": round(ratio, 3),
        "buys_m5": buys,
        "sells_m5": sells,
        "bias": "BUY" if ratio > 0.6 else "SELL" if ratio < 0.4 else "NEUTRAL",
    }


# ── Price cross-check (DexScreener vs Gecko divergence) ──────────────────

def cross_check_price_base(address: str) -> dict:
    """Compare DexScreener vs GeckoTerminal price for a Base token.

    Returns {price_ds, price_gecko, divergence_pct, flag}.
    flag is PRICE-DIVERGENCE when the two sources disagree >5% — a cheap
    manipulation / stale-data signal.
    """
    from .dexscreener import fetch_token as ds_fetch
    from .geckoterminal import fetch_token as gecko_fetch

    ds = ds_fetch(address)
    gk = gecko_fetch(address)
    if not ds or not gk or not ds.price_usd or not gk.price_usd:
        return {"price_ds": ds.price_usd if ds else None,
                "price_gecko": gk.price_usd if gk else None,
                "divergence_pct": None, "flag": "INSUFFICIENT-DATA"}
    div = abs(ds.price_usd - gk.price_usd) / max(ds.price_usd, gk.price_usd) * 100
    return {
        "price_ds": ds.price_usd,
        "price_gecko": gk.price_usd,
        "divergence_pct": round(div, 2),
        "flag": "PRICE-DIVERGENCE" if div > 5.0 else "OK",
    }
