"""MESH perceptive-precision indicators.

Pure functions over raw DexScreener pair lists. This is the aggregator moat:
instead of reading a single top pair, we aggregate across every Base pair to
derive TRUE depth, multi-window momentum, and a confidence gate.

Everything here is deterministic and unit-testable — no network I/O.
"""
from __future__ import annotations

# ── true liquidity depth ──────────────────────────────────────────────────

def aggregate_depth(pairs: list[dict]) -> dict:
    """Total routable depth across ALL Base pairs (not just the top pair).

    Returns total liquidity, volume-weighted stats, top-pair dominance, and a
    venue/depth map. top_dominance > 0.8 means one pool carries the liquidity
    (concentration risk — a rug/pull from that pool hollows the token).
    """
    liqs = [float((p.get("liquidity") or {}).get("usd") or 0) for p in pairs]
    vols = [float((p.get("volume") or {}).get("h24") or 0) for p in pairs]
    total_liq = sum(liqs)
    total_vol = sum(vols)
    top_liq = max(liqs) if liqs else 0.0
    n_meaningful = sum(1 for x in liqs if x >= 1000)
    # venue breakdown for the route: which DEX carries how much depth
    venues: dict[str, float] = {}
    for p, l in zip(pairs, liqs):
        d = p.get("dexId") or "unknown"
        venues[d] = venues.get(d, 0.0) + l
    return {
        "total_liquidity_usd": round(total_liq, 2),
        "total_vol24h_usd": round(total_vol, 2),
        "top_liquidity_usd": round(top_liq, 2),
        "top_dominance": round(top_liq / total_liq, 3) if total_liq else 0.0,
        "num_pools": len(liqs),
        "num_pools_1k": n_meaningful,
        "venues": {k: round(v, 2) for k, v in sorted(venues.items(), key=lambda kv: -kv[1])},
        "venue_count": len(venues),
    }


# ── multi-window momentum ─────────────────────────────────────────────────

def momentum_profile(pairs: list[dict]) -> dict:
    """Derive trend regime from the top pair's multi-window priceChange + txns.

    DexScreener gives m5/h1/h6/h24 priceChange (%) and txns (buys/sells) per
    window. We turn that into:
      - price trend across windows (acceleration = 2nd derivative)
      - buy pressure per window (0-100, 50 neutral)
      - a single momentum score (0-100) favouring persistent, sustained buy
        pressure (second-wave) and penalizing short-lived pumps.
    """
    if not pairs:
        return {}
    top = max(pairs, key=lambda p: (p.get("liquidity") or {}).get("usd", 0) or 0)
    pc = top.get("priceChange") or {}
    tx = top.get("txns") or {}

    def _bp(win: str):
        t = tx.get(win) or {}
        b, s = t.get("buys", 0), t.get("sells", 0)
        tot = b + s
        return round(b / tot * 100, 1) if tot else None

    def _pc(win: str):
        v = pc.get(win)
        return round(float(v), 2) if v is not None else None

    m5, h1, h6, h24 = _pc("m5"), _pc("h1"), _pc("h6"), _pc("h24")
    bp5, bp1, bp6, bp24 = _bp("m5"), _bp("h1"), _bp("h6"), _bp("h24")

    # acceleration: is 1h momentum greater than 24h baseline? (sustained climb)
    accel = None
    if h1 is not None and h24 is not None:
        accel = round(h1 - (h24 / 24.0), 3)

    score = 0.0
    # buy pressure: 50 neutral, >60 buy-dominant, <40 sell-dominant
    if bp1 is not None:
        score += (bp1 - 50.0) * 0.5
    if bp6 is not None:
        score += (bp6 - 50.0) * 0.25
    if bp24 is not None:
        score += (bp24 - 50.0) * 0.15
    # price trend momentum (recent matters most)
    if h1 is not None:
        score += max(-15, min(15, h1 * 1.2))
    if accel is not None:
        score += max(-10, min(10, accel * 1.5))
    score = round(max(0.0, min(100.0, 50.0 + score)), 1)

    regime = "PERSISTENT-BUY" if (bp1 and bp1 > 60 and bp6 and bp6 > 50) else \
             ("SPIKE" if (bp1 and bp1 > 70 and (bp6 or 50) <= 55) else \
             ("SELL-OFF" if (bp1 and bp1 < 40) else \
             ("RANGE" if bp24 is not None and abs(bp24 - 50) < 10 else "BUILDING")))
    return {
        "momentum_score": score,
        "price_m5": m5, "price_h1": h1, "price_h6": h6, "price_h24": h24,
        "buy_pressure_m5": bp5, "buy_pressure_h1": bp1,
        "buy_pressure_h6": bp6, "buy_pressure_h24": bp24,
        "acceleration_h1_vs_baseline": accel,
        "regime": regime,
    }


# ── confidence gate ───────────────────────────────────────────────────────

def confidence(depth: dict, momentum: dict, n_sources: int,
               cross_check_ok: bool, fresh: bool) -> dict:
    """0-100 confidence that a token is a real, tradeable, healthy market.

    Penalizes: thin depth, extreme top-dominance (concentration), divergent
    cross-source pricing, single-source opacity, staleness, and wash-y
    momentum regimes. ARMED verdicts should require confidence >= threshold.
    """
    score = 40.0  # base: enough to be a WATCH, not enough to ARM alone
    total_liq = depth.get("total_liquidity_usd", 0) or 0
    # depth: log scale $5k→~8, $50k→~22, $500k→~36 (weighted more than score engine)
    if total_liq > 0:
        score += min(36.0, 6.0 * (len(str(int(total_liq))) - 1) + 2.0)
    # concentration penalty
    dom = depth.get("top_dominance", 0) or 0
    if dom > 0.8:
        score -= 12.0
    elif dom > 0.6:
        score -= 5.0
    # source corroboration
    score += min(12.0, 4.0 * (n_sources - 1))
    # cross-source price agreement
    if not cross_check_ok:
        score -= 18.0
    # freshness
    if fresh:
        score += 6.0
    else:
        score -= 8.0
    # healthy vs wash regime
    reg = (momentum or {}).get("regime", "")
    if reg == "SELL-OFF":
        score -= 10.0
    # require at least SOME routable depth to be a candidate
    if total_liq < 1000:
        score = max(0.0, min(score, 20.0))
    score = round(max(0.0, min(100.0, score)), 1)
    return {
        "confidence": score,
        "level": "HIGH" if score >= 70 else ("MEDIUM" if score >= 50 else "LOW"),
        "depth_ok": total_liq >= 5000,
        "concentration_ok": dom <= 0.8,
        "corroborated": n_sources >= 2,
        "price_aligned": cross_check_ok,
    }
