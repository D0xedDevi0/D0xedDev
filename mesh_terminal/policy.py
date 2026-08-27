"""PolicyEngine — dry-run shadow fills ONLY until explicitly promoted.

PAPER MODE IS THE DEFAULT AND LOUDLY LABELED. Kill switch halts everything.
Positions persist to the SQLite ledger (survive restarts, dedup across polls)
and get marked-to-market + stop-loss/take-profit closed each cycle.
"""
from __future__ import annotations

import uuid

from .ledger import Ledger
from .schema import BusEvent, TokenSignal


class Position:
    def __init__(self, sig: TokenSignal, size_eth: float, entry_px_usd: float | None,
                 quote_id: str | None = None):
        self.token = sig.token
        self.size_eth = size_eth
        self.entry_px = entry_px_usd
        self.entry_score = sig.score
        self.paper_pnl_usd = 0.0
        self.quote_id = quote_id
        self.closed = False


class PolicyEngine:
    MODE = "PAPER"          # never flip to LIVE without human GO + signer review
    MAX_SIZE_ETH = 0.05
    MIN_SCORE_ARMED = 85.0

    def __init__(self, bus, executor=None, ledger: Ledger | None = None):
        self.bus = bus
        self.executor = executor          # BankrExecutor — real quotes, paper fills
        self.ledger = ledger or Ledger(bus=bus)
        self.kill_switch = False
        self.positions: list[Position] = []
        # hydrate prior open positions so `already-in` dedup holds across polls
        self._open_tokens = {p["token"].upper() for p in self.ledger.open_positions()}

    def evaluate(self, sig: TokenSignal, eth_usd: float = 3200.0) -> str:
        if self.kill_switch:
            self.bus.publish(BusEvent("policy", "policy", "KILL SWITCH ACTIVE — no action"))
            return "killed"
        if sig.verdict == "BLOCKED":
            return "blocked"
        if sig.verdict != "ARMED":
            return "watch"
        token = sig.token.upper()
        if token in self._open_tokens:
            return "already-in"
        size = min(self.MAX_SIZE_ETH, 0.4 * self.MAX_SIZE_ETH * (sig.score / 50.0))
        # real aggregated pricing via Bankr (quote-only; swap never fired in PAPER)
        fill = None
        if self.executor is not None:
            fill = self.executor.quote_and_paper_fill(sig)
        pos = Position(sig, size_eth=round(size, 4), entry_px_usd=sig.price_usd,
                       quote_id=fill["quote_id"] if fill else None)
        # persist to the durable ledger
        self.ledger.open_position(
            sig.token, sig.address, size_eth=pos.size_eth, entry_px=sig.price_usd,
            entry_score=sig.score, quote_id=pos.quote_id,
        )
        self._open_tokens.add(token)
        self.bus.publish(BusEvent(
            "exec", "policy",
            f"◉ PAPER FILL ${sig.token} {pos.size_eth:.4f} ETH "
            f"@ ${sig.price_usd if sig.price_usd else 'n/a'} · score {sig.score} · NO FUNDS MOVED",
        ))
        self.bus.publish(BusEvent(
            "social", "policy",
            f"proof-card queued → @D0xedDevi0 (${sig.token} paper entry, lineage attached)",
        ))
        return "filled"

    def mark_to_market(self, prices: dict[str, float | None], eth_usd: float = 3200.0) -> None:
        """Update paper PnL from latest prices + auto-close SL/TP losers/winners."""
        for p in self.ledger.open_positions():
            cur = prices.get(p["token"].upper())
            if not cur or not p["entry_px"]:
                continue
            self.ledger.mark_to_market(p["id"], cur, eth_usd)
            move_pct = (cur - p["entry_px"]) / p["entry_px"]
            # dry-run risk gates
            if move_pct <= -0.15:
                self.ledger.close_position(p["id"], cur, "STOP-LOSS", eth_usd)
            elif move_pct >= 0.40:
                self.ledger.close_position(p["id"], cur, "TAKE-PROFIT", eth_usd)

    def session_summary(self) -> dict:
        s = self.ledger.summary()
        open_pos = self.ledger.open_positions()
        wins = sum(1 for p in open_pos if p["paper_pnl_usd"] > 0)
        return {
            "mode": self.MODE + " ◉ NO CUSTODY · NFA/DYOR",
            "open_positions": len(open_pos),
            "paper_pnl_usd": s["total_pnl"],
            "realized_pnl": s["realized_pnl"],
            "unrealized_pnl": s["unrealized_pnl"],
            "win_rate": f"{wins}/{len(open_pos)}" if open_pos else "n/a",
            "kill_switch": self.kill_switch,
        }
