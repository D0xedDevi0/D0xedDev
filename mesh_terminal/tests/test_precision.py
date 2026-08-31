#!/usr/bin/env python3
"""MESH perceptive-precision test suite.

Tests the aggregator moat (Strike 5): true liquidity depth, multi-window
momentum, the confidence gate, stale-address self-heal, and the best-venue
router. Uses deterministic fixture data where possible and live DexScreener
for the self-heal/router integration tests.

Run:  cd /opt/data/D0XEDDEV && python3 -m pytest mesh_terminal/tests/test_precision.py -v
or:   python3 mesh_terminal/tests/test_precision.py
"""
from __future__ import annotations

import sys
import os
from pathlib import Path

# allow running as a script too
sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

from mesh_terminal.indicators import aggregate_depth, momentum_profile, confidence
from mesh_terminal.engine import SignalEngine
from mesh_terminal.schema import TokenSignal, BusEvent


# ── fixtures ───────────────────────────────────────────────────────────────

def _mk_pairs():
    return [
        {"dexId": "uniswap", "liquidity": {"usd": 900000},
         "volume": {"h24": 200000},
         "priceChange": {"m5": 0.4, "h1": 3.0, "h6": 15.0, "h24": 40.0},
         "txns": {"m5": {"buys": 9, "sells": 1}, "h1": {"buys": 80, "sells": 20},
                  "h6": {"buys": 300, "sells": 100}, "h24": {"buys": 900, "sells": 400}}},
        {"dexId": "aerodrome", "liquidity": {"usd": 60000},
         "volume": {"h24": 15000},
         "priceChange": {"m5": 0.2, "h1": 2.0, "h6": 10.0, "h24": 30.0},
         "txns": {"m5": {"buys": 4, "sells": 2}, "h1": {"buys": 40, "sells": 20},
                  "h6": {"buys": 120, "sells": 60}, "h24": {"buys": 400, "sells": 250}}},
        {"dexId": "sushiswap", "liquidity": {"usd": 3000},
         "volume": {"h24": 500}, "priceChange": {}, "txns": {}},
    ]


# ── aggregate_depth ────────────────────────────────────────────────────────

def test_depth_aggregates_true_liquidity():
    d = aggregate_depth(_mk_pairs())
    assert d["total_liquidity_usd"] == pytest_approx(963000.0)
    assert d["num_pools"] == 3
    assert d["venue_count"] == 3
    assert d["num_pools_1k"] == 3
    assert d["top_liquidity_usd"] == 900000.0
    # top dominance = 900000/963000, rounded to 3
    assert pytest_approx(d["top_dominance"], 0.005) == 0.935
    assert d["venues"]["uniswap"] == 900000.0


def test_depth_single_pool_is_concentrated():
    d = aggregate_depth([_mk_pairs()[0]])
    assert d["top_dominance"] == 1.0
    assert d["venue_count"] == 1


# ── momentum_profile ──────────────────────────────────────────────────────

def test_momentum_persistent_buy():
    m = momentum_profile(_mk_pairs())
    assert m["regime"] == "PERSISTENT-BUY"
    assert m["momentum_score"] > 60
    assert m["buy_pressure_h1"] > 70
    assert m["price_h24"] == 40.0


def test_momentum_sell_off():
    pairs = _mk_pairs()
    pairs[0]["txns"] = {"m5": {"buys": 1, "sells": 9},
                        "h1": {"buys": 20, "sells": 80},
                        "h6": {"buys": 80, "sells": 200},
                        "h24": {"buys": 200, "sells": 700}}
    pairs[0]["priceChange"] = {"m5": -3.0, "h1": -8.0, "h6": -20.0, "h24": -30.0}
    m = momentum_profile(pairs)
    assert m["regime"] == "SELL-OFF"
    assert m["momentum_score"] < 40


def test_momentum_empty_pairs():
    assert momentum_profile([]) == {}


# ── confidence ────────────────────────────────────────────────────────────

def test_confidence_high_when_real():
    dep = aggregate_depth(_mk_pairs())
    mom = momentum_profile(_mk_pairs())
    c = confidence(dep, mom, n_sources=3, cross_check_ok=True, fresh=True)
    assert c["level"] == "HIGH"
    assert c["confidence"] >= 70
    assert c["depth_ok"] and c["corroborated"] and c["price_aligned"]


def test_confidence_low_when_thin_and_divergent():
    dep = {"total_liquidity_usd": 800.0, "top_dominance": 1.0, "num_pools": 1,
           "venue_count": 1}
    c = confidence(dep, {"regime": "SELL-OFF"}, n_sources=1,
                   cross_check_ok=False, fresh=False)
    assert c["level"] == "LOW"
    assert c["confidence"] < 35


# ── engine gate: confidence blocks ARMED ─────────────────────────────────

def _scoring_sig(token, confidence, level, regime=""):
    """A signal that genuinely scores >= 85 (≥2 sources, strong liq+mentions)
    so score_all reaches ARMED before the confidence gate applies."""
    return TokenSignal(
        token=token, sources={"dexscreener", "xcli", "geckoterminal"},
        mention_count_1h=80, liquidity_usd=500_000, vol24h=1_000_000,
        price_usd=0.01, last_seen=__import__("time").time(),
        confidence=confidence, confidence_level=level, regime=regime,
    )


def test_engine_demotes_low_confidence_from_armed():
    bus = _mem_bus()
    eng = SignalEngine(bus)
    high = _scoring_sig("HI", 70.0, "HIGH")
    low = _scoring_sig("LO", 30.0, "LOW")
    eng.ingest(high)
    eng.ingest(low)
    eng.score_all()
    # sanity: both actually score >= 85 (else the test proves nothing)
    assert high.score >= 85 and low.score >= 85
    assert eng.tokens["HI"].verdict == "ARMED"
    assert eng.tokens["LO"].verdict == "WATCH"   # demoted by confidence gate


def test_engine_never_arms_sell_off():
    bus = _mem_bus()
    eng = SignalEngine(bus)
    s = _scoring_sig("DUMP", 80.0, "HIGH", regime="SELL-OFF")
    eng.ingest(s)
    eng.score_all()
    assert s.score >= 85                      # would otherwise arm on score
    assert eng.tokens["DUMP"].verdict == "WATCH"


def test_engine_flags_concentrated():
    bus = _mem_bus()
    eng = SignalEngine(bus)
    s = _scoring_sig("CONC", 70.0, "HIGH")
    s.top_dominance = 0.95
    eng.ingest(s)
    eng.score_all()
    assert "CONCENTRATED" in eng.tokens["CONC"].risk_flags


# ── stale-address self-heal (live integration) ───────────────────────────

def test_self_heal_stale_address_live():
    """A Base ticker whose stored address has no pairs should re-resolve to
    the live pair and pick up real depth. Uses live DexScreener for KEYCAT."""
    from mesh_terminal.adapters.dexscreener import enrich_indicators
    stale = TokenSignal(token="KEYCAT", chain="base",
                        address="0xe4f39130ae2c143914ee04d4f470051df3edddbd",
                        sources={"dexscreener", "xcli"}, mention_count_1h=5,
                        price_usd=0.0008, score=99.0)
    enrich_indicators(stale)
    # must have self-healed to the live address + gained depth + confidence
    assert "resolver-fix" in stale.sources
    assert stale.address.lower() != "0xe4f39130ae2c143914ee04d4f470051df3edddbd"
    assert stale.total_liq_usd and stale.total_liq_usd > 10000
    assert stale.confidence is not None


# ── router (live integration) ────────────────────────────────────────────

def test_router_recommends_venue_live():
    from mesh_terminal.router import resolve_route
    r = resolve_route("KEYCAT", "0x9a26F5433671751C3276a065f57e5a02D2817973",
                      notional_usd=25)
    assert r["token"] == "KEYCAT"
    assert r["chain"] == "base"
    assert r["recommendation"] in ("bankr-aggregator", "aerodrome-cl", "no-route")
    # real depth from the full pair list
    assert r["depth"]["total_liquidity_usd"] > 0
    assert r["depth"]["venue_count"] >= 1


# ── helpers ───────────────────────────────────────────────────────────────

def _mem_bus():
    from mesh_terminal.bus import EventBus
    return EventBus(":memory:")


def pytest_approx(v, tol=0.01):
    class _A:
        def __init__(s): s.v = v; s.tol = tol
        def __eq__(s, o):
            return abs(s.v - o) <= s.tol
        def __repr__(s): return f"~{s.v}"
    return _A()


# allow `python3 file.py` to run all tests without pytest
if __name__ == "__main__":
    import traceback
    fns = [v for k, v in sorted(globals().items()) if k.startswith("test_")]
    passed = failed = 0
    for fn in fns:
        try:
            fn()
            print(f"  PASS  {fn.__name__}")
            passed += 1
        except Exception:
            print(f"  FAIL  {fn.__name__}")
            traceback.print_exc()
            failed += 1
    print(f"\n{passed} passed, {failed} failed")
    sys.exit(1 if failed else 0)
