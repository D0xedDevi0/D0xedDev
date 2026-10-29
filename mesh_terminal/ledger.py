"""MESH Terminal ledger — durable paper positions + daily PnL.

Phase 2: moves positions out of process memory into SQLite so they survive
restarts and accumulate across days. Two tables live in the same bus.db:

  positions  — every paper fill (open/closed), entry + live MTM
  pnl_daily  — per-day rollup: realized + unrealized + win/loss

Pure stdlib. The PolicyEngine writes here; serve.py reads here.
"""
from __future__ import annotations

import json
import sqlite3
import time
from datetime import datetime, timezone
from pathlib import Path

from .bus import EventBus
from .schema import BusEvent

# Stop-loss / take-profit paper gates (Phase 2 dry-run risk management).
STOP_LOSS_PCT = -0.15      # close at -15% from entry
TAKE_PROFIT_PCT = 0.40     # close at +40% from entry

# Bad-print quarantine: a position whose entry price disagrees with the market
# by more than this factor (either direction) had a wrong ENTRY — nothing moves
# 100x inside one poll window. Closed at zero PnL, labeled, kept for audit.
QUARANTINE_REASON = "INVALID-PRICE"
BAD_PRINT_RATIO = 100.0

DEFAULT_DB = Path(__file__).resolve().parent / "data" / "bus.db"


def _today() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


class Ledger:
    """SQLite-backed paper position + daily PnL store (shared with bus.db)."""

    def __init__(self, bus: EventBus | None = None, db_path: str | Path = DEFAULT_DB):
        self.bus = bus
        self.db = sqlite3.connect(str(db_path), check_same_thread=False)
        self._init_tables()

    def _init_tables(self) -> None:
        self.db.executescript(
            """
            CREATE TABLE IF NOT EXISTS positions (
                id            TEXT PRIMARY KEY,
                token         TEXT NOT NULL,
                address       TEXT,
                size_eth      REAL NOT NULL,
                entry_px      REAL,
                entry_score   REAL,
                quote_id      TEXT,
                opened_ts     REAL NOT NULL,
                status        TEXT NOT NULL DEFAULT 'open',   -- open | closed
                current_px    REAL,
                paper_pnl_usd REAL NOT NULL DEFAULT 0,
                realized_pnl  REAL,
                closed_ts     REAL,
                close_reason  TEXT
            );
            CREATE INDEX IF NOT EXISTS idx_pos_status ON positions(status);
            CREATE INDEX IF NOT EXISTS idx_pos_opened ON positions(opened_ts);

            CREATE TABLE IF NOT EXISTS pnl_daily (
                date           TEXT PRIMARY KEY,
                open_positions INTEGER NOT NULL DEFAULT 0,
                realized_pnl   REAL NOT NULL DEFAULT 0,
                unrealized_pnl REAL NOT NULL DEFAULT 0,
                total_pnl      REAL NOT NULL DEFAULT 0,
                wins           INTEGER NOT NULL DEFAULT 0,
                losses         INTEGER NOT NULL DEFAULT 0
            );
            """
        )
        self.db.commit()

    # ------------------------------------------------------------ positions
    def open_position(self, token: str, address: str | None, size_eth: float,
                      entry_px: float | None, entry_score: float,
                      quote_id: str | None = None, pos_id: str | None = None) -> str:
        import uuid
        pid = pos_id or uuid.uuid4().hex[:12]
        self.db.execute(
            "INSERT OR REPLACE INTO positions "
            "(id, token, address, size_eth, entry_px, entry_score, quote_id, "
            " opened_ts, status, current_px, paper_pnl_usd) "
            "VALUES (?,?,?,?,?,?,?,?, 'open', ?, 0)",
            (pid, token.upper(), address, size_eth, entry_px, entry_score,
             quote_id, time.time(), entry_px),
        )
        self.db.commit()
        if self.bus:
            self.bus.publish(BusEvent(
                "ledger", "ledger",
                f"📒 position {pid} open · ${token.upper()} {size_eth:.4f} ETH @ ${entry_px or 'n/a'}",
            ))
        return pid

    def open_positions(self) -> list[dict]:
        rows = self.db.execute(
            "SELECT * FROM positions WHERE status='open' ORDER BY opened_ts DESC"
        ).fetchall()
        return [self._row(d) for d in rows]

    def all_positions(self, limit: int = 200) -> list[dict]:
        rows = self.db.execute(
            "SELECT * FROM positions ORDER BY opened_ts DESC LIMIT ?", (limit,)
        ).fetchall()
        return [self._row(d) for d in rows]

    def get(self, pos_id: str) -> dict | None:
        row = self.db.execute("SELECT * FROM positions WHERE id=?", (pos_id,)).fetchone()
        return self._row(row) if row else None

    @staticmethod
    def _row(d: tuple) -> dict:
        return {
            "id": d[0], "token": d[1], "address": d[2], "size_eth": d[3],
            "entry_px": d[4], "entry_score": d[5], "quote_id": d[6],
            "opened_ts": d[7], "status": d[8], "current_px": d[9],
            "paper_pnl_usd": d[10], "realized_pnl": d[11], "closed_ts": d[12],
            "close_reason": d[13],
        }

    def mark_to_market(self, pos_id: str, current_px: float, eth_usd: float = 3200.0) -> float:
        """Update a position's live price + unrealized PnL. Returns pnl_usd."""
        p = self.get(pos_id)
        if not p or p["status"] != "open" or not p["entry_px"]:
            return 0.0
        pnl = (current_px - p["entry_px"]) / p["entry_px"] * p["size_eth"] * eth_usd
        pnl = round(pnl, 2)
        self.db.execute(
            "UPDATE positions SET current_px=?, paper_pnl_usd=? WHERE id=?",
            (current_px, pnl, pos_id),
        )
        self.db.commit()
        return pnl

    def close_position(self, pos_id: str, current_px: float, reason: str,
                       eth_usd: float = 3200.0) -> float:
        """Close a paper position at current price, bank realized PnL. Returns realized."""
        p = self.get(pos_id)
        if not p or p["status"] != "open":
            return 0.0
        if p["entry_px"]:
            realized = (current_px - p["entry_px"]) / p["entry_px"] * p["size_eth"] * eth_usd
        else:
            realized = p["paper_pnl_usd"]
        realized = round(realized, 2)
        self.db.execute(
            "UPDATE positions SET status='closed', current_px=?, paper_pnl_usd=?, "
            "realized_pnl=?, closed_ts=?, close_reason=? WHERE id=?",
            (current_px, realized, realized, time.time(), reason, pos_id),
        )
        self.db.commit()
        if self.bus:
            self.bus.publish(BusEvent(
                "ledger", "ledger",
                f"🔒 {reason.upper()} CLOSE ${p['token']} {pos_id} · realized {realized:+.2f} USD",
            ))
        return realized

    # ------------------------------------------------------------ quarantine
    def quarantine_position(self, pos_id: str, token: str, entry_px: float | None,
                            mark_px: float | None, detail: str = "") -> None:
        """Close a position whose entry price is provably a bad print, at ZERO PnL.

        A paper ledger that banks a 7-zero price error is worse than no ledger:
        the number leaks into win-rate, daily rollup and anything built on top.
        The row is kept (entry/mark still readable) and labeled, never deleted,
        so the bad print stays auditable.
        """
        self.db.execute(
            "UPDATE positions SET status='closed', paper_pnl_usd=0, realized_pnl=0, "
            "closed_ts=?, close_reason=? WHERE id=?",
            (time.time(), f"{QUARANTINE_REASON}{' · ' + detail if detail else ''}", pos_id),
        )
        self.db.commit()
        if self.bus:
            self.bus.publish(BusEvent(
                "risk", "ledger",
                f"🚫 {QUARANTINE_REASON} ${token} {pos_id} → 0 PnL ({detail or 'bad print'})"))

    def quarantined(self, limit: int = 200) -> list[dict]:
        rows = self.db.execute(
            "SELECT * FROM positions WHERE close_reason LIKE ? ORDER BY closed_ts DESC LIMIT ?",
            (f"{QUARANTINE_REASON}%", limit),
        ).fetchall()
        return [self._row(d) for d in rows]

    # ------------------------------------------------------------ pnl rollup
    def roll_daily(self, eth_usd: float = 3200.0) -> dict:
        """Aggregate today's open/closed positions into the pnl_daily row."""
        today = _today()
        rows = self.all_positions(limit=100000)
        open_rows = [r for r in rows if r["status"] == "open"]
        realized = sum(r["realized_pnl"] or 0 for r in rows
                       if r["status"] == "closed")
        unrealized = sum(r["paper_pnl_usd"] or 0 for r in open_rows)
        wins = sum(1 for r in rows if r["status"] == "closed" and (r["realized_pnl"] or 0) > 0)
        losses = sum(1 for r in rows if r["status"] == "closed" and (r["realized_pnl"] or 0) < 0)
        row = {
            "date": today, "open_positions": len(open_rows),
            "realized_pnl": round(realized, 2), "unrealized_pnl": round(unrealized, 2),
            "total_pnl": round(realized + unrealized, 2), "wins": wins, "losses": losses,
        }
        self.db.execute(
            "INSERT OR REPLACE INTO pnl_daily "
            "(date, open_positions, realized_pnl, unrealized_pnl, total_pnl, wins, losses) "
            "VALUES (?,?,?,?,?,?,?)",
            (row["date"], row["open_positions"], row["realized_pnl"], row["unrealized_pnl"],
             row["total_pnl"], row["wins"], row["losses"]),
        )
        self.db.commit()
        return row

    def pnl_series(self, days: int = 7) -> list[dict]:
        rows = self.db.execute(
            "SELECT * FROM pnl_daily ORDER BY date DESC LIMIT ?", (days,)
        ).fetchall()
        cols = ["date", "open_positions", "realized_pnl", "unrealized_pnl",
                "total_pnl", "wins", "losses"]
        return [dict(zip(cols, r)) for r in rows][::-1]

    def summary(self) -> dict:
        open_rows = self.open_positions()
        realized = sum(r["realized_pnl"] or 0 for r in self.all_positions()
                       if r["status"] == "closed")
        unrealized = sum(r["paper_pnl_usd"] or 0 for r in open_rows)
        return {
            "open_positions": len(open_rows),
            "realized_pnl": round(realized, 2),
            "unrealized_pnl": round(unrealized, 2),
            "total_pnl": round(realized + unrealized, 2),
            "mode": "PAPER ◉ NO CUSTODY · NFA/DYOR",
        }
