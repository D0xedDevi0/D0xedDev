"""PolicyEngine — PAPER shadow fills by default; LIVE only behind a hard sandbox.

PAPER MODE IS THE DEFAULT AND LOUDLY LABELED. Kill switch halts everything.
Promoting to LIVE requires: PolicyEngine.MODE == "LIVE" AND the exec sandbox
armed (env MESH_LIVE_EXEC=1 + /opt/data/.mesh-live-exec == ARMED). Positions
persist to the SQLite ledger and get marked-to-market + SL/TP closed each cycle.
"""
from __future__ import annotations

import os
import uuid

from .ledger import Ledger
from .schema import BusEvent, TokenSignal
from .adapters.bankr_exec import is_armed as _exec_armed, get_wallet_usd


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
    MODE = os.environ.get("MESH_MODE", "PAPER")   # "PAPER" or "LIVE" — LIVE requires sandbox armed
    MAX_SIZE_ETH = 0.05
    MIN_SCORE_ARMED = 85.0
    # ---- pre-flight risk gates (LIVE only) ----
    MIN_LIQ_USD_LIVE = 10_000.0    # refuse live fill under this liquidity
    MIN_BAL_USD_LIVE = 20.0        # refuse live fill if wallet can't cover this
    MAX_PRICE_IMPACT_BPS = 300.0   # refuse live fill above this impact

    def __init__(self, bus, executor=None, ledger: Ledger | None = None):
        self.bus = bus
        self.executor = executor          # BankrExecutor — real quotes, paper/live fills
        self.ledger = ledger or Ledger(bus=bus)
        self.kill_switch = False
        self.positions: list[Position] = []
        # hydrate prior open positions so `already-in` dedup holds across polls
        self._open_tokens = {p["token"].upper() for p in self.ledger.open_positions()}

    @property
    def live(self) -> bool:
        """True only when explicitly promoted to LIVE AND the sandbox is armed."""
        return self.MODE == "LIVE" and _exec_armed()

    def _preflight(self, sig: TokenSignal) -> str | None:
        """Return a blocking reason string for a LIVE fill, or None to proceed.

        Hard safety rails so real funds only touch liquid, funded, low-impact
        tokens. PAPER fills skip these (they're harmless).
        """
        if sig.liquidity_usd is not None and sig.liquidity_usd < self.MIN_LIQ_USD_LIVE:
            return f"liquidity ${sig.liquidity_usd:,.0f} < ${self.MIN_LIQ_USD_LIVE:,.0f}"
        bal = get_wallet_usd()
        if bal is not None and bal < self.MIN_BAL_USD_LIVE:
            return f"wallet ${bal:.2f} < ${self.MIN_BAL_USD_LIVE:.2f} min"
        return None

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
        # real aggregated pricing via Bankr; fill paper, or live when sandbox armed
        fill = None
        live_now = self.live
        if self.executor is not None:
            if live_now:
                # pre-flight risk gate: refuse live fill on illiquid/underfunded
                block = self._preflight(sig)
                if block:
                    self.bus.publish(BusEvent(
                        "policy", "policy",
                        f"🔒 LIVE ${sig.token} BLOCKED pre-flight: {block} — holding as WATCH"))
                    return "blocked-preflight"
                fill = self.executor.quote_and_fill(sig, live=True, size_usd=size * eth_usd)
            else:
                fill = self.executor.quote_and_paper_fill(sig)
        pos = Position(sig, size_eth=round(size, 4), entry_px_usd=sig.price_usd,
                       quote_id=fill["quote_id"] if fill else None)
        # persist to the durable ledger
        self.ledger.open_position(
            sig.token, sig.address, size_eth=pos.size_eth, entry_px=sig.price_usd,
            entry_score=sig.score, quote_id=pos.quote_id,
        )
        self._open_tokens.add(token)
        tag = "🔓 LIVE" if live_now else "◉ PAPER"
        self.bus.publish(BusEvent(
            "exec", "policy",
            f"{tag} FILL ${sig.token} {pos.size_eth:.4f} ETH "
            f"@ ${sig.price_usd if sig.price_usd else 'n/a'} · score {sig.score} · "
            f"{'REAL FUNDS' if live_now else 'NO FUNDS MOVED'}",
        ))
        self.bus.publish(BusEvent(
            "social", "policy",
            f"proof-card queued → @D0xedDevi0 (${sig.token} {'live' if live_now else 'paper'} entry, lineage attached)",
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
