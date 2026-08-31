"""MESH Terminal schemas — TokenSignal and BusEvent."""
from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field


def now() -> float:
    return time.time()


@dataclass
class TokenSignal:
    token: str                     # symbol e.g. "BONDED"
    chain: str = "base"
    address: str | None = None
    sources: set[str] = field(default_factory=set)   # which adapters saw it
    first_seen: float = field(default_factory=now)
    last_seen: float = field(default_factory=now)

    # market snapshot (latest wins)
    price_usd: float | None = None
    market_cap: float | None = None
    liquidity_usd: float | None = None
    vol24h: float | None = None

    # perceptive precision (computed at ingest from FULL pair list)
    total_liq_usd: float | None = None       # true depth across ALL base pairs
    top_dominance: float | None = None       # top-pool share (concentration risk)
    num_pools: int = 0
    venue_count: int = 0
    momentum_score: float | None = None      # 0-100 multi-window trend
    regime: str = ""                         # PERSISTENT-BUY|SPIKE|SELL-OFF|RANGE|BUILDING
    confidence: float | None = None          # 0-100 tradeable-market confidence
    confidence_level: str = ""               # HIGH|MEDIUM|LOW

    # execution venue (computed at ingest — which path CAN fill this token)
    exec_venue: str = ""          # "aerodrome-cl" | "uniswap-v3" | "low-liq" | ""
    top_dex: str = ""             # dexId of the highest-liquidity pair

    # social
    mention_count_1h: int = 0

    # risk
    risk_flags: list[str] = field(default_factory=list)  # e.g. "HONEYPOT-SIGNAL"

    # computed
    score: float = 0.0
    verdict: str = ""              # "", "ARMED", "WATCH", "BLOCKED"
    score_components: dict = field(default_factory=dict)  # engine-computed
    _meta_components: dict = field(default_factory=dict)  # ingest metadata (velocity)

    def fuse(self, other: "TokenSignal") -> None:
        """Merge another adapter's view of the same token into self."""
        self.sources |= other.sources
        self.last_seen = max(self.last_seen, other.last_seen)
        # carry identity + market fields forward from the richer view
        if self.address is None and other.address is not None:
            self.address = other.address
        if self.chain == "base" and other.chain != "base":
            self.chain = other.chain
        for f in ("price_usd", "market_cap", "liquidity_usd", "vol24h"):
            v = getattr(other, f)
            if v is not None:
                setattr(self, f, v)
        # perceptive-precision fields: richer view wins
        for f in ("total_liq_usd", "top_dominance", "num_pools", "venue_count",
                  "momentum_score", "regime", "confidence", "confidence_level"):
            v = getattr(other, f)
            if v:
                setattr(self, f, v)
        self.mention_count_1h += other.mention_count_1h
        if other._meta_components:
            self._meta_components = dict(other._meta_components)
        for v in ("exec_venue", "top_dex"):
            if other and getattr(other, v, ""):
                setattr(self, v, getattr(other, v))
        for flag in other.risk_flags:
            if flag not in self.risk_flags:
                self.risk_flags.append(flag)


@dataclass
class BusEvent:
    kind: str                      # ingest / correlate / score / risk / policy / exec / social
    source: str                    # adapter or engine component
    text: str
    ts: float = field(default_factory=now)
    id: str = field(default_factory=lambda: uuid.uuid4().hex[:12])

    def line(self) -> str:
        t = time.strftime("%H:%M:%S", time.gmtime(self.ts))
        return f"{t} {self.source:<11} {self.text}"
