"""MESH Terminal operator CLI.

  python3 -m mesh_terminal.cli poll     # run one ingest+score cycle
  python3 -m mesh_terminal.cli signal top [N]
  python3 -m mesh_terminal.cli tail [N]
  python3 -m mesh_terminal.cli session
  python3 -m mesh_terminal.cli positions [N]
  python3 -m mesh_terminal.cli quote TOKEN [amount]
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

_BASE = Path(__file__).resolve().parent / "data"
DB = _BASE / "bus.db"
STATE = _BASE / "engine_state.json"
TAIL_EXPORT = _BASE / "bus_tail.json"
LEDGER_EXPORT = _BASE / "ledger_state.json"


def _load():
    from .bus import EventBus
    return EventBus(DB)


def cmd_poll():
    """One full cycle; persists signals to engine_state for cross-process reads."""
    from .adapters.dexscreener import DexScreenerAdapter, WATCHLIST_DEFAULT
    from .adapters.xcli_mentions import XMentionsAdapter
    from .demo import RISKY
    from .engine import SignalEngine

    bus = _load()
    eng = SignalEngine(bus)
    # hydrate prior state so correlation accumulates across polls
    if STATE.exists():
        _state = json.loads(STATE.read_text())
        _toks = _state.get("tokens", []) if isinstance(_state, dict) else _state
        for d in _toks:
            from .schema import TokenSignal
            s = TokenSignal(token=d["token"], chain=d.get("chain", "base"),
                            address=d.get("address"), sources=set(d["sources"]),
                            mention_count_1h=d["mentions"], risk_flags=d["risk_flags"],
                            price_usd=d["price"], market_cap=d["mc"],
                            liquidity_usd=d["liq"], vol24h=d["vol"],
                            score=d.get("score", 0.0),
                            score_components=d.get("components", {}))
            s.verdict = d.get("verdict", "")
            eng.tokens[s.token.upper()] = s
    pol = eng.tokens.pop("JITOSOL", None)  # re-assert gate fresh each cycle

    dx = DexScreenerAdapter(bus, WATCHLIST_DEFAULT)
    x = XMentionsAdapter(bus)
    from .adapters.resolver import Resolver
    from .adapters.discover import TrendingDiscovery
    from .adapters.new_pools import NewPoolsDiscovery
    from .adapters.bankr_exec import BankrExecutor
    from .policy import PolicyEngine
    from .ledger import Ledger
    resolver = Resolver(bus)
    trending = TrendingDiscovery(bus)
    new_pools = NewPoolsDiscovery(bus)
    executor = BankrExecutor(bus)
    ledger = Ledger(bus=bus, db_path=DB)
    policy = PolicyEngine(bus, executor=executor, ledger=ledger)

    # 1) watchlist + fresh discovery (market data, multi-chain:
    #    base dual-source + solana gecko + algorand vestige)
    from .adapters.multichain import solana_new_pools, algorand_trending, multichain_risk
    for sig in (dx.poll() + trending.discover() + new_pools.discover()
                + solana_new_pools(limit=8) + algorand_trending(limit=6)):
        for flag in multichain_risk(sig):
            if flag not in sig.risk_flags:
                sig.risk_flags.append(flag)
        eng.ingest(sig)
    # 2) mentions (social) → resolve each to Base market data → fusion
    mention_sigs = x.poll(max_files=10)
    tickers = [s.token for s in mention_sigs]
    for sig in mention_sigs:
        eng.ingest(sig)
    for sig in resolver.resolve(tickers):
        eng.ingest(sig)
    # 2a) perceptive-precision enrichment (Strike 5): attach TRUE depth (all
    #     Base pairs), multi-window momentum, and confidence. Runs AFTER fusion.
    #     Target only route-relevant tokens (verdict set or mentioned) to keep
    #     the poll fast — enriching the full 1000+ universe would fan out a
    #     DexScreener fetch per token per cycle.
    from .adapters.dexscreener import enrich_indicators
    _targets = [sig for sig in eng.tokens.values()
                if sig.chain == "base" and sig.address
                and (sig.verdict or sig.mention_count_1h or sig.score >= 55)]
    for sig in _targets:
        enrich_indicators(sig)
    # 2b) price cross-check: DexScreener vs Gecko divergence on tracked Base
    #     tokens — >5% disagreement flags manipulation/stale data.
    #     Scoped to route-relevant tokens (same set as enrichment) so the poll
    #     stays fast; deep divergence checking matters on tokens that could arm.
    from .adapters.multichain import cross_check_price_base
    from .schema import BusEvent
    _cc_targets = [sig for sig in eng.tokens.values()
                   if sig.chain == "base" and sig.address and sig.price_usd
                   and (sig.verdict or sig.mention_count_1h or sig.score >= 55)]
    for sig in _cc_targets:
        key = sig.token
        cc = cross_check_price_base(sig.address)
        if cc["flag"] == "PRICE-DIVERGENCE" and "PRICE-DIVERGENCE" not in sig.risk_flags:
            sig.risk_flags.append("PRICE-DIVERGENCE")
            sig._meta_components["price_divergence_pct"] = cc["divergence_pct"]
            bus.publish(BusEvent(
                "risk", "cross-check",
                f"⚠️ ${key} price divergence {cc['divergence_pct']}% (ds ${cc['price_ds']:.6f} vs gecko ${cc['price_gecko']:.6f})",
            ))
    # 3) risky token proves the gate every cycle
    for sig in [pol] if pol else []:
        eng.ingest(sig)
    eng.ingest(RISKY)
    eng.score_all()

    # 4) route ARMED signals through the paper policy (real quotes, no fills)
    for s in list(eng.tokens.values()):
        if s.verdict == "ARMED":
            policy.evaluate(s)

    # 5) mark open paper positions to market + auto SL/TP close (Phase 2 persistence)
    from .adapters.dexscreener import fetch_token
    open_pos = ledger.open_positions()
    prices: dict[str, float | None] = {}
    for p in open_pos:
        if p["address"]:
            sig = fetch_token(p["address"])
            prices[p["token"].upper()] = sig.price_usd if sig else None
    policy.mark_to_market(prices)
    ledger.roll_daily()

    STATE.parent.mkdir(parents=True, exist_ok=True)
    STATE.write_text(json.dumps({"updated": time.time(), "tokens": [
        {"token": s.token, "chain": s.chain, "address": s.address,
         "sources": sorted(s.sources), "mentions": s.mention_count_1h,
         "risk_flags": s.risk_flags, "price": s.price_usd, "mc": s.market_cap,
         "liq": s.liquidity_usd, "vol": s.vol24h, "score": s.score,
         "verdict": s.verdict,
         "exec_venue": getattr(s, "exec_venue", ""), "top_dex": getattr(s, "top_dex", ""),
         "components": getattr(s, "score_components", {}),
         "total_liq": getattr(s, "total_liq_usd", None),
         "top_dominance": getattr(s, "top_dominance", None),
         "num_pools": getattr(s, "num_pools", 0),
         "venue_count": getattr(s, "venue_count", 0),
         "momentum_score": getattr(s, "momentum_score", None),
         "regime": getattr(s, "regime", ""),
         "confidence": getattr(s, "confidence", None),
         "confidence_level": getattr(s, "confidence_level", "")}
        for s in eng.tokens.values()
    ]}, indent=2))
    TAIL_EXPORT.write_text(json.dumps(
        [{"ts": e.ts, "kind": e.kind, "source": e.source, "text": e.text} for e in bus.tail(60)],
        indent=2))
    LEDGER_EXPORT.write_text(json.dumps({
        "positions": ledger.all_positions(limit=100),
        "pnl_series": ledger.pnl_series(days=7),
        "summary": ledger.summary(),
    }, indent=2, default=str))
    print(f"🟦 poll complete · {len(eng.tokens)} tokens · {len(ledger.open_positions())} open · "
          f"{ledger.summary()['total_pnl']:+.2f} USD paper PnL")


def cmd_signal_top(n: int = 5):
    data = json.loads(STATE.read_text()) if STATE.exists() else []
    data.sort(key=lambda d: -d.get("score", 0))
    print("🟦 TOP SIGNALS")
    for i, d in enumerate(data[:n], 1):
        flag = " 🚫" if d["verdict"] == "BLOCKED" else (" ⚡" if d["verdict"] == "ARMED" else "")
        src = "+".join(d["sources"])
        print(f"  {i}. ${d['token']:<10} {d['score']:>5} · {src}{flag}")


def cmd_tail(n: int = 25):
    for e in _load().tail(n)[::-1]:
        print(f"  {e.line()}")


def cmd_session():
    if not STATE.exists():
        print("no state yet — run `poll` first"); return
    data = json.loads(STATE.read_text())
    armed = sum(1 for d in data if d["verdict"] == "ARMED")
    blocked = sum(1 for d in data if d["verdict"] == "BLOCKED")
    print(f"🟦 SESSION · PAPER ◉ NO CUSTODY")
    print(f"  tracked: {len(data)} · armed: {armed} · blocked: {blocked}")
    st = _load().stats()
    print(f"  bus events: {st['total']} {st['by_kind']}")


def cmd_positions(limit: int = 15):
    """Show the durable paper position ledger + PnL."""
    from .ledger import Ledger
    lg = Ledger(db_path=DB)
    s = lg.summary()
    print(f"🟦 LEDGER · PAPER ◉ · total {s['total_pnl']:+.2f} USD "
          f"(realized {s['realized_pnl']:+.2f} / unreal {s['unrealized_pnl']:+.2f})")
    print(f"   open: {s['open_positions']}")
    for p in lg.open_positions()[:limit]:
        pct = ((p['current_px'] - p['entry_px']) / p['entry_px'] * 100
               if p['entry_px'] and p['current_px'] else 0)
        print(f"   ◉ ${p['token']:<8} {p['size_eth']:.4f} ETH @ ${p['entry_px']:.6f} "
              f"→ ${p['current_px']:.6f} ({pct:+.1f}%) · {p['paper_pnl_usd']:+.2f} USD")
    print("   pnl series (7d):")
    for r in lg.pnl_series(7):
        print(f"      {r['date']}  realized {r['realized_pnl']:+.2f}  unreal {r['unrealized_pnl']:+.2f}  "
              f"open {r['open_positions']}")


def cmd_quote(token: str, amount: str = "0.01"):
    """Real Bankr aggregator quote — WETH → token on Base."""
    from .adapters.resolver import resolve_base
    sig = resolve_base(token)
    if sig is None or not sig.address:
        print(f"no base pair found for ${token}"); return
    from .adapters.bankr_exec import get_quote, preview_swap, WETH, is_armed
    q = get_quote(WETH, sig.address, amount)
    if q is None:
        print("quote failed"); return
    print(f"🟦 QUOTE ${sig.token} · base · {q['from']['symbol']}→{q['to']['symbol']}")
    print(f"  sell : {q['from']['amount']} (${q['from']['usdValue']})")
    print(f"  buy  : {float(q['to']['formattedAmount']):,.4f} ${sig.token} (${q['to']['usdValue']})")
    print(f"  impact {q.get('priceImpactBps')}bps · slip {q.get('slippageBps')}bps · quoteId {q.get('quoteId','')[:12]}…")
    # LIVE-EXEC PREVIEW: show the exact transaction without broadcasting
    pv = preview_swap(q)
    print(f"\n  🔬 LIVE-EXEC PREVIEW (not broadcast): POST /wallet/swap")
    print(f"    fromToken {pv['fromToken'][:8]}… → toToken {pv['toToken'][:8]}…")
    print(f"    amount {pv['amount']} · minBuyAmount {pv['minBuyAmount'][:14]}…")
    print(f"    slippageBps {pv['slippageBps']} · quoteId {pv['quoteId'][:12]}…")
    print(f"    idempotencyKey {pv['idempotencyKey']}")
    print(f"    armed: {is_armed()}")


def cmd_arm(armed: bool):
    """Arm/disarm the live-exec sandbox (hard kill-switch file)."""
    from .adapters.bankr_exec import arm as _arm, is_armed
    _arm(armed)
    print(f"🟦 live-exec sandbox {'ARMED' if armed else 'DISARMED'} → env MESH_LIVE_EXEC={'1' if armed else ''}")
    print(f"   effective armed (needs BOTH env + file): {is_armed()}")
    print("   WARNING: arming + MESH_LIVE_EXEC=1 enables REAL swaps. Confirm first.")


def cmd_fund():
    """Show live funding status + pre-flight gate readiness for live exec."""
    from .adapters.bankr_exec import (
        is_armed, get_wallet_usd, get_native_balance_usd, get_token_balance_usd,
        USDC, DEFAULT_MAX_TRADE_USD,
    )
    from .policy import PolicyEngine
    armed = is_armed()
    native = get_native_balance_usd()
    usdc = get_token_balance_usd(USDC)
    total = get_wallet_usd()
    print("🟦 MESH LIVE-EXEC · FUNDING + GATE STATUS")
    print(f"   sandbox       : {'🔓 ARMED' if armed else '◉ DISARMED'} (needs MESH_LIVE_EXEC=1 + arm file)")
    print("   wallet        : 0xf8f96d… (Bankr)")
    print(f"   native ETH    : ${native:.2f}" if native is not None else "   native ETH    : n/a (error)")
    print(f"   USDC          : ${usdc:.2f}" if usdc is not None else "   USDC          : n/a (error)")
    print(f"   TOTAL         : ${total:.2f}" if total is not None else "   TOTAL         : n/a (error)")
    ready = (total or 0) >= PolicyEngine.MIN_BAL_USD_LIVE
    print(f"   min balance   : ${PolicyEngine.MIN_BAL_USD_LIVE:.2f} → {'✅ READY' if ready else '❌ UNDERFUNDED'}")
    print(f"   min liquidity : ${PolicyEngine.MIN_LIQ_USD_LIVE:,.0f} (per-token live gate)")
    print(f"   max trade     : ${DEFAULT_MAX_TRADE_USD:.2f} (MESH_MAX_TRADE_USD)")
    print("   preflight     : liquidity floor + balance check + impact cap = ALL enforced before real fill")


def main():
    args = sys.argv[1:]
    if not args:
        print(__doc__); return
    cmd = args[0]
    if cmd == "poll":
        cmd_poll()
    elif cmd == "signal" and len(args) > 1 and args[1] == "top":
        cmd_signal_top(int(args[2]) if len(args) > 2 else 5)
    elif cmd == "tail":
        cmd_tail(int(args[1]) if len(args) > 1 else 25)
    elif cmd == "session":
        cmd_session()
    elif cmd == "positions":
        cmd_positions(int(args[1]) if len(args) > 1 else 15)
    elif cmd == "arm" and len(args) > 1 and args[1] in ("on", "off", "1", "0", "true", "false"):
        cmd_arm(args[1] in ("on", "1", "true"))
    elif cmd == "fund":
        cmd_fund()
    elif cmd == "quote" and len(args) > 1:
        cmd_quote(args[1].lstrip("$").upper(), args[2] if len(args) > 2 else "0.01")
    else:
        print(__doc__)


if __name__ == "__main__":
    main()
