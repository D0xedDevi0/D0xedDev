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

DB = Path("/opt/data/D0XEDDEV-private/mesh_terminal/data/bus.db")
STATE = Path("/opt/data/D0XEDDEV-private/mesh_terminal/data/engine_state.json")
TAIL_EXPORT = Path("/opt/data/D0XEDDEV-private/mesh_terminal/data/bus_tail.json")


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
    for sig in dx.poll() + x.poll(max_files=10) + ([pol] if pol else []) + [RISKY]:
        eng.ingest(sig)
    eng.score_all()

    STATE.parent.mkdir(parents=True, exist_ok=True)
    STATE.write_text(json.dumps([
        {"token": s.token, "chain": s.chain, "address": s.address,
         "sources": sorted(s.sources), "mentions": s.mention_count_1h,
         "risk_flags": s.risk_flags, "price": s.price_usd, "mc": s.market_cap,
         "liq": s.liquidity_usd, "vol": s.vol24h, "score": s.score,
         "verdict": s.verdict}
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
    else:
        print(__doc__)


if __name__ == "__main__":
    main()
