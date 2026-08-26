"""MESH Terminal operator CLI.

  python3 -m mesh_terminal.cli poll     # run one ingest+score cycle
  python3 -m mesh_terminal.cli signal top [N]
  python3 -m mesh_terminal.cli tail [N]
  python3 -m mesh_terminal.cli session
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

_BASE = Path(__file__).resolve().parent / "data"
DB = _BASE / "bus.db"
STATE = _BASE / "engine_state.json"
TAIL_EXPORT = _BASE / "bus_tail.json"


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
        for d in json.loads(STATE.read_text()):
            from .schema import TokenSignal
            s = TokenSignal(token=d["token"], chain=d.get("chain", "base"),
                            address=d.get("address"), sources=set(d["sources"]),
                            mention_count_1h=d["mentions"], risk_flags=d["risk_flags"],
                            price_usd=d["price"], market_cap=d["mc"],
                            liquidity_usd=d["liq"], vol24h=d["vol"])
            eng.tokens[s.token.upper()] = s
    pol = eng.tokens.pop("JITOSOL", None)  # re-assert gate fresh each cycle

    dx = DexScreenerAdapter(bus, WATCHLIST_DEFAULT)
    x = XMentionsAdapter(bus)
    from .adapters.resolver import Resolver
    from .adapters.discover import TrendingDiscovery
    from .adapters.bankr_exec import BankrExecutor
    from .policy import PolicyEngine
    resolver = Resolver(bus)
    trending = TrendingDiscovery(bus)
    executor = BankrExecutor(bus)
    policy = PolicyEngine(bus, executor=executor)

    # 1) watchlist + fresh discovery (market data)
    for sig in dx.poll() + trending.discover():
        eng.ingest(sig)
    # 2) mentions (social) → resolve each to Base market data → fusion
    mention_sigs = x.poll(max_files=10)
    tickers = [s.token for s in mention_sigs]
    for sig in mention_sigs:
        eng.ingest(sig)
    for sig in resolver.resolve(tickers):
        eng.ingest(sig)
    # 3) risky token proves the gate every cycle
    for sig in [pol] if pol else []:
        eng.ingest(sig)
    eng.ingest(RISKY)
    eng.score_all()

    # 4) route ARMED signals through the paper policy (real quotes, no fills)
    for s in list(eng.tokens.values()):
        if s.verdict == "ARMED":
            policy.evaluate(s)

    STATE.parent.mkdir(parents=True, exist_ok=True)
    STATE.write_text(json.dumps([
        {"token": s.token, "chain": s.chain, "address": s.address,
         "sources": sorted(s.sources), "mentions": s.mention_count_1h,
         "risk_flags": s.risk_flags, "price": s.price_usd, "mc": s.market_cap,
         "liq": s.liquidity_usd, "vol": s.vol24h, "score": s.score,
         "verdict": s.verdict,
         "components": getattr(s, "score_components", {})}
        for s in eng.tokens.values()
    ], indent=2))
    TAIL_EXPORT.write_text(json.dumps(
        [{"ts": e.ts, "kind": e.kind, "source": e.source, "text": e.text} for e in bus.tail(60)],
        indent=2))
    print(f"🟦 poll complete · {len(eng.tokens)} tokens tracked · receipts → {TAIL_EXPORT}")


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


def cmd_quote(token: str, amount: str = "0.01"):
    """Real Bankr aggregator quote — WETH → token on Base."""
    from .adapters.resolver import resolve_base
    sig = resolve_base(token)
    if sig is None or not sig.address:
        print(f"no base pair found for ${token}"); return
    from .adapters.bankr_exec import get_quote, WETH
    q = get_quote(WETH, sig.address, amount)
    if q is None:
        print("quote failed"); return
    print(f"🟦 QUOTE ${sig.token} · base · {q['from']['symbol']}→{q['to']['symbol']}")
    print(f"  sell : {q['from']['amount']} (${q['from']['usdValue']})")
    print(f"  buy  : {float(q['to']['formattedAmount']):,.4f} ${sig.token} (${q['to']['usdValue']})")
    print(f"  impact {q.get('priceImpactBps')}bps · slip {q.get('slippageBps')}bps · quoteId {q.get('quoteId','')[:12]}…")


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
    elif cmd == "quote" and len(args) > 1:
        cmd_quote(args[1].lstrip("$").upper(), args[2] if len(args) > 2 else "0.01")
    else:
        print(__doc__)


if __name__ == "__main__":
    main()
