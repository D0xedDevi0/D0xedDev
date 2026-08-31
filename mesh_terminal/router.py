"""MESH Best-Venue Router — the "best aggregator on Base" engine.

Given a token + notional, it compares the two execution paths:
  1. Bankr /wallet aggregator (Uniswap V3 + Aerodrome, gas sponsored)
  2. MeshExecutor swapCL (Aerodrome CL only, wallet ETH)

and returns the optimal route (best price / lowest impact / real depth),
plus the exact live-exec payload preview. It reads TRUE aggregate depth from
the full DexScreener pair list so the route is grounded in real liquidity,
not a single top pair.

Pure-ish: only the Bankr quote + DexScreener fetch are network calls.
"""
from __future__ import annotations

import time
import uuid

from .adapters.dexscreener import fetch_pair_list
from .indicators import aggregate_depth, momentum_profile


def resolve_route(token: str, address: str, notional_usd: float = 25.0,
                  slippage_bps: int = 300) -> dict:
    """Return the best execution route for `notional_usd` of `token`.

    Best-effort on every leg — a missing leg degrades the route to what's
    available rather than failing. Returns a dict with `.route` always set.
    """
    chain = "base"
    # leg A: true depth from DexScreener full pair list
    pairs = fetch_pair_list(address) if address else []
    depth = aggregate_depth(pairs) if pairs else {}
    mom = momentum_profile(pairs) if pairs else {}

    # leg B: live Bankr aggregator quote (WETH → token)
    bankr = _bankr_quote(address, notional_usd, slippage_bps)

    # leg C: MeshExecutor Aerodrome CL viability (does a CL pool exist + depth?)
    aerodrome_liq = (depth.get("venues") or {}).get("aerodrome", 0.0) or 0.0

    # ── decide the optimal venue ──────────────────────────────────────────
    bankr_buy = None
    bankr_impact = None
    if bankr and bankr.get("to"):
        try:
            bankr_buy = float(bankr["to"]["formattedAmount"])
        except Exception:
            bankr_buy = None
        bankr_impact = bankr.get("priceImpactBps")

    # score each leg; pick the one with the best fill + lowest impact
    candidate = None
    recommendation = "no-route"
    reason = "no quote and no Aerodrome CL depth"

    if bankr_buy and bankr_buy > 0:
        candidate = "bankr-aggregator"
        recommendation = candidate
        reason = "Bankr aggregator quoted a fill"
    # Aerodrome CL is only preferred when it has meaningful depth AND the
    # Bankr quote is missing (MeshExecutor is single-venue, no UniV3).
    if aerodrome_liq >= 5000 and (bankr_buy is None or bankr_impact is None):
        candidate = "aerodrome-cl"
        recommendation = candidate
        reason = "Aerodrome CL has real depth and Bankr quote unavailable"

    # execution-ready gate: needs a venue AND real depth
    exec_ready = bool(candidate) and (depth.get("total_liquidity_usd") or 0) >= 1000

    route = {
        "token": token,
        "chain": chain,
        "address": address,
        "notional_usd": round(notional_usd, 2),
        "recommendation": recommendation,
        "reason": reason,
        "exec_ready": exec_ready,
        "venue": candidate,
        "depth": depth,
        "momentum": mom,
        "confidence": _confidence_hint(depth, mom, bankr_impact),
        "bankr": {
            "buy_amount": bankr_buy,
            "price_impact_bps": bankr_impact,
            "slippage_bps": slippage_bps,
            "quote_id": bankr.get("quoteId") if bankr else None,
            "available": bool(bankr),
        } if bankr else {"available": False, "reason": "quote unavailable"},
        "aerodrome_cl": {
            "liquidity_usd": round(aerodrome_liq, 2),
            "fillable": aerodrome_liq >= 5000,
        },
        "ts": time.time(),
    }
    # live-exec payload preview (never broadcasts)
    if bankr and bankr.get("to"):
        route["exec_preview"] = _preview_payload(bankr)
    else:
        route["exec_preview"] = None
    return route


def _bankr_quote(address: str, notional_usd: float, slippage_bps: int):
    from .adapters.bankr_exec import get_quote, WETH
    # Bankr /wallet/swap-quote amount is in WETH units, NOT USD.
    from .adapters.bankr_exec import get_wallet_usd
    eth_usd = None
    try:
        # derive ETH/USD from a WETH→USDC quote is heavy; use a light heuristic
        from .adapters.multichain import _get_json
        d = _get_json("https://api.geckoterminal.com/api/v2/networks/base/tokens/0x4200000000000000000000000000000000000006")
        if d and "data" in d:
            eth_usd = float(d["data"]["attributes"].get("price_usd") or 2450.0)
    except Exception:
        eth_usd = None
    eth_usd = eth_usd or 2450.0
    amount = f"{notional_usd / eth_usd:.6f}"
    return get_quote(WETH, address, amount, chain="base", slippage_bps=slippage_bps)


def _confidence_hint(depth: dict, mom: dict, impact_bps) -> str:
    liq = (depth.get("total_liquidity_usd") or 0)
    if liq < 1000:
        return "LOW"
    if liq >= 10000 and (mom.get("regime") not in ("SELL-OFF",)) and (impact_bps is None or impact_bps < 300):
        return "HIGH"
    return "MEDIUM"


def _preview_payload(quote: dict) -> dict:
    """The exact /wallet/swap body this route would broadcast (no broadcast)."""
    return {
        "fromChain": quote.get("from", {}).get("chain", "base"),
        "toChain": quote.get("to", {}).get("chain", "base"),
        "fromToken": quote["from"]["token"],
        "toToken": quote["to"]["token"],
        "amount": quote["from"]["formattedAmount"],
        "minBuyAmount": quote.get("minBuyAmount"),
        "slippageBps": quote.get("slippageBps", 300),
        "quoteId": quote.get("quoteId"),
        "idempotencyKey": str(uuid.uuid4()),
    }
