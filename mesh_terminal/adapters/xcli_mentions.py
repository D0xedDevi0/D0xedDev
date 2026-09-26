"""X mentions adapter — bridges the credit-free xcli pipeline into the bus.

Reads whatever mention JSON snapshots exist; normalizes to TokenSignals by
extracting $TICKERS from mention text. Gracefully no-ops when no fresh data.
"""
from __future__ import annotations

import json
import re
import time
from pathlib import Path

from ..schema import BusEvent, TokenSignal

TICKER_RE = re.compile(r"\$([A-Za-z][A-Za-z0-9]{1,15})")

# known noise / avoid list (per D0xed scanner policy)
BLOCKLIST = {"OPENAI", "MFER", "SOSO", "JITOSOL", "USDC", "USDT", "ETH", "WETH", "CBBTC", "SOL"}


def _iter_mention_files(roots: list[str]):
    for r in roots:
        p = Path(r).expanduser()
        if not p.exists():
            continue
        for f in sorted(p.glob("*.json"), key=lambda x: x.stat().st_mtime, reverse=True):
            try:
                data = json.loads(f.read_text())
            except Exception:
                continue
            yield f, data


def _texts(data) -> list[tuple[str, float]]:
    """Yield (text, ts) from any known xcli/xurl JSON shape."""
    out = []
    if isinstance(data, list):
        items = data
    elif isinstance(data, dict):
        items = data.get("data") or data.get("tweets") or []
    else:
        # Snapshot holds a bare JSON scalar/string (e.g. a quoted CLI error or
        # rate-limit notice). Nothing to mine — no-op instead of crashing poll().
        return out
    if isinstance(items, dict):
        items = items.get("data", [])
    for t in items if isinstance(items, list) else []:
        if not isinstance(t, dict):
            continue
        txt = t.get("text") or ""
        created = t.get("created_at")
        ts = 0.0
        if isinstance(created, str) and len(created) >= 19:
            try:
                ts = time.mktime(time.strptime(created[:19], "%Y-%m-%dT%H:%M:%S"))
            except Exception:
                pass
        out.append((txt, ts))
    return out


class XMentionsAdapter:
    def __init__(self, bus, roots: list[str] | None = None):
        self.bus = bus
        self.roots = roots or [
            "/opt/data/xurl_work",
            "/opt/data",
        ]

    def poll(self, max_files: int = 12) -> list[TokenSignal]:
        counts: dict[str, int] = {}
        n_files = 0
        for f, data in _iter_mention_files(self.roots):
            if n_files >= max_files:
                break
            texts = _texts(data)
            if not texts:
                continue
            n_files += 1
            for txt, _ts in texts:
                for m in TICKER_RE.findall(txt):
                    tk = m.upper()
                    if tk in BLOCKLIST:
                        # publish a blocked-ingest receipt for the trail
                        if tk in ("JITOSOL", "OPENAI", "MFER", "SOSO"):
                            self.bus.publish(BusEvent("ingest", "xcli", f"${tk} on blocklist → dropped"))
                        continue
                    counts[tk] = counts.get(tk, 0) + 1
        out = []
        for tk, c in sorted(counts.items(), key=lambda kv: -kv[1]):
            out.append(TokenSignal(token=tk, sources={"xcli"}, mention_count_1h=c))
            self.bus.publish(BusEvent("ingest", "xcli", f"${tk} mentions ×{c}"))
        return out
