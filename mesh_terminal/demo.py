"""MESH Terminal end-to-end shadow demo — live DexScreener + real mention snapshots."""
from __future__ import annotations

import sys
import time

from .adapters.dexscreener import DexScreenerAdapter, fetch_token
from .adapters.xcli_mentions import XMentionsAdapter
from .bus import EventBus
from .engine import SignalEngine
from .policy import PolicyEngine
from .schema import BusEvent, TokenSignal

# watchlist: address -> hint (seeded with DEVIO; extend freely)
WATCHLIST = {
    "0x112fD9bB2f09777CfcaDeFeD92B3935568F20BA3": "DEVIO",
}

# synthetic risk-flagged token to prove the gate works
RISKY = TokenSignal(
    token="JITOSOL", sources={"xcli"}, mention_count_1h=44,
    risk_flags=["HONEYPOT-SIGNAL", "DEV-FLAGGED"],
)


def banner():
    print("\n🟦 MESH TERMINAL — SIGNAL → ROUTE → EXECUTE → PROVE")
    print("   MODE: PAPER ◉ NO CUSTODY · NFA/DYOR · killswitch ready\n")


def run(cycles: int = 1):
    bus = EventBus()          # in-memory; pass a path for durable receipts
    engine = SignalEngine(bus)
    policy = PolicyEngine(bus)

    def printer(ev: BusEvent):
        print(f"  {ev.line()}")

    bus.subscribe(printer)

    banner()
    dx = DexScreenerAdapter(bus, WATCHLIST)
    x = XMentionsAdapter(bus)

    for c in range(1, cycles + 1):
        print(f"\n── cycle {c} ──")
        for sig in dx.poll():
            engine.ingest(sig)
        for sig in x.poll(max_files=8):
            engine.ingest(sig)
        # risky token proves the gate every cycle
        engine.ingest(RISKY)
        engine.score_all()

        prices = {s.token: s.price_usd for s in engine.tokens.values()}
        for s in engine.top(3):
            if s.verdict == "ARMED":
                policy.evaluate(s)
        policy.mark_to_market(prices)

    print("\n── TOP SIGNALS ──")
    for i, s in enumerate(engine.top(5), 1):
        src = "+".join(sorted(s.sources))
        flag = " 🚫" if s.verdict == "BLOCKED" else (" ⚡" if s.verdict == "ARMED" else "")
        print(f"  {i}. ${s.token:<10} score {s.score:>5} · {src:<28}{flag}")

    print("\n── SESSION (PAPER ◉) ──")
    for k, v in policy.session_summary().items():
        print(f"  {k}: {v}")
    print("\n── BUS STATS ──")
    print(" ", bus.stats())
    bus.export_json("/tmp/mesh_bus_tail.json", n=50)
    print("  receipts → /tmp/mesh_bus_tail.json")


if __name__ == "__main__":
    run(int(sys.argv[1]) if len(sys.argv) > 1 else 1)
