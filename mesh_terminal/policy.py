"""PolicyEngine — dry-run shadow fills ONLY until explicitly promoted.

PAPER MODE IS THE DEFAULT AND LOUDLY LABELED. Kill switch halts everything.
"""
from __future__ import annotations

import uuid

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

    def __init__(self, bus, executor=None):
        self.bus = bus
        self.executor = executor          # BankrExecutor — real quotes, paper fills
        self.kill_switch = False
        self.positions: list[Position] = []

    def evaluate(self, sig: TokenSignal, eth_usd: float = 3200.0) -> str:
        if self.kill_switch:
            self.bus.publish(BusEvent("policy", "policy", "KILL SWITCH ACTIVE — no action"))
            return "killed"
        if sig.verdict == "BLOCKED":
            return "blocked"
        if sig.verdict != "ARMED":
            return "watch"
        if any(not p.closed and p.token == sig.token for p in self.positions):
            return "already-in"
        size = min(self.MAX_SIZE_ETH, 0.4 * self.MAX_SIZE_ETH * (sig.score / 50.0))
        # real aggregated pricing via Bankr (quote-only; swap never fired in PAPER)
        fill = None
        if self.executor is not None:
            fill = self.executor.quote_and_paper_fill(sig)
        pos = Position(sig, size_eth=round(size, 4), entry_px_usd=sig.price_usd,
                       quote_id=fill["quote_id"] if fill else None)
        self.positions.append(pos)
        self.bus.publish(BusEvent(
            "exec", "policy",
            f"◉ PAPER FILL ${sig.token} {size:.4f} ETH "
            f"@ ${sig.price_usd if sig.price_usd else 'n/a'} · score {sig.score} · NO FUNDS MOVED",
        ))
        self.bus.publish(BusEvent(
            "social", "policy",
            f"proof-card queued → @D0xedDevi0 (${sig.token} paper entry, lineage attached)",
        ))
        return "filled"

    def mark_to_market(self, prices: dict[str, float | None], eth_usd: float = 3200.0) -> None:
        """Update paper PnL from latest prices."""
        for p in self.positions:
            if p.closed or p.entry_px is None:
                continue
            cur = prices.get(p.token)
            if cur:
                p.paper_pnl_usd = round((cur - p.entry_px) / p.entry_px * p.size_eth * eth_usd, 2)

    def session_summary(self) -> dict:
        open_pos = [p for p in self.positions if not p.closed]
        wins = sum(1 for p in open_pos if p.paper_pnl_usd > 0)
        return {
            "mode": self.MODE + " ◉ NO CUSTODY · NFA/DYOR",
            "open_positions": len(open_pos),
            "paper_pnl_usd": round(sum(p.paper_pnl_usd for p in open_pos), 2),
            "win_rate": f"{wins}/{len(open_pos)}" if open_pos else "n/a",
            "kill_switch": self.kill_switch,
        }
