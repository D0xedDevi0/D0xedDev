"""EventBus — in-process pub/sub with SQLite-persisted tail.

Pure stdlib. Subscribers are callables; the DB keeps the durable receipt trail.
"""
from __future__ import annotations

import json
import sqlite3
import threading
from pathlib import Path

from .schema import BusEvent


class EventBus:
    def __init__(self, db_path: str | Path = ":memory:"):
        self._subs: list = []
        self._lock = threading.Lock()
        self.db = sqlite3.connect(str(db_path), check_same_thread=False)
        self.db.execute(
            "CREATE TABLE IF NOT EXISTS events ("
            "id TEXT PRIMARY KEY, ts REAL, kind TEXT, source TEXT, text TEXT)"
        )
        self.db.commit()

    def subscribe(self, fn) -> None:
        with self._lock:
            self._subs.append(fn)

    def publish(self, ev: BusEvent) -> None:
        self.db.execute(
            "INSERT OR REPLACE INTO events VALUES (?,?,?,?,?)",
            (ev.id, ev.ts, ev.kind, ev.source, ev.text),
        )
        self.db.commit()
        with self._lock:
            subs = list(self._subs)
        for fn in subs:
            fn(ev)

    def tail(self, n: int = 30) -> list[BusEvent]:
        rows = self.db.execute(
            "SELECT id,ts,kind,source,text FROM events ORDER BY ts DESC LIMIT ?", (n,)
        ).fetchall()
        return [BusEvent(kind=k, source=s, text=t, ts=ts, id=i) for i, ts, k, s, t in rows]

    def stats(self) -> dict:
        n = self.db.execute("SELECT COUNT(*) FROM events").fetchone()[0]
        by_kind = dict(
            self.db.execute("SELECT kind, COUNT(*) FROM events GROUP BY kind").fetchall()
        )
        return {"total": n, "by_kind": by_kind}

    def export_json(self, path: str | Path, n: int = 200) -> None:
        evs = self.tail(n)
        Path(path).write_text(
            json.dumps([{"ts": e.ts, "kind": e.kind, "source": e.source, "text": e.text} for e in evs], indent=2)
        )
