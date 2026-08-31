"""SignalEngine — correlate, score, risk-gate. The moat (v0 heuristics).

Score = weighted blend of social velocity, liquidity depth, holder-proxy,
volatility/volume signal, and source diversity. Risk gate hard-blocks on flags.
"""
from __future__ import annotations

import math

from .schema import BusEvent, TokenSignal


class SignalEngine:
    # v0 heuristic weights — every change must pass shadow-mode metrics first
    W_SOURCES = 18.0      # per extra source beyond first, capped
    W_MENTIONS = 22.0     # log-scaled mentions
    W_LIQ = 20.0          # log-scaled liquidity
    W_VOL = 15.0          # vol/liq turnover ratio
    W_FRESH = 10.0        # recently seen bonus
    W_MOMENTUM = 12.0     # multi-window buy-pressure/trend regime
    W_CONFIDENCE = 10.0   # tradeable-market confidence gate
    # ARMED requires confidence at/above this (perceptive-precision gate)
    MIN_CONFIDENCE_ARMED = 55.0

    def __init__(self, bus):
        self.bus = bus
        self.tokens: dict[str, TokenSignal] = {}

    def ingest(self, sig: TokenSignal) -> TokenSignal:
        key = sig.token.upper()
        cur = self.tokens.get(key)
        if cur is None:
            self.tokens[key] = sig
            self.bus.publish(BusEvent("correlate", "engine", f"new track ${key} src={sorted(sig.sources)}"))
        else:
            n_before = len(cur.sources)
            cur.fuse(sig)
            if len(cur.sources) > n_before:
                self.bus.publish(BusEvent(
                    "correlate", "engine",
                    f"fused {len(cur.sources)} sources → ${key} ({'+'.join(sorted(cur.sources))})",
                ))
        return self.tokens[key]

    def score_all(self) -> None:
        for key, sig in self.tokens.items():
            comp = {}
            # source diversity
            comp["sources"] = min(len(sig.sources) - 1, 3) * self.W_SOURCES
            # social velocity (log scale: 1→0, 10→22, 100→44 capped)
            comp["social"] = min(math.log10(max(sig.mention_count_1h, 1)) * self.W_MENTIONS, self.W_MENTIONS * 2)
            # liquidity depth ($5k→~11pts, $500k→~31pts)
            comp["liquidity"] = 0.0
            if sig.liquidity_usd:
                comp["liquidity"] = min(math.log10(max(sig.liquidity_usd, 1000)) * 6.6, self.W_LIQ)
            # volume turnover
            comp["volume"] = 0.0
            if sig.vol24h and sig.liquidity_usd and sig.liquidity_usd > 0:
                ratio = sig.vol24h / sig.liquidity_usd
                comp["volume"] = min(ratio * self.W_VOL, self.W_VOL)
            # freshness
            import time
            comp["fresh"] = self.W_FRESH if (time.time() - sig.last_seen) < 3600 else 0.0
            # momentum regime (0-100 score → scaled into component)
            comp["momentum"] = 0.0
            if sig.momentum_score is not None:
                comp["momentum"] = (sig.momentum_score / 100.0) * self.W_MOMENTUM
            # confidence (0-100 → scaled)
            comp["confidence"] = 0.0
            if sig.confidence is not None:
                comp["confidence"] = (sig.confidence / 100.0) * self.W_CONFIDENCE

            sig.score = round(min(sum(comp.values()), 99.0), 1)
            sig.score_components = {k: round(v, 1) for k, v in comp.items()}
            # preserve non-score metadata (e.g. velocity) attached at ingest
            for k, v in getattr(sig, "_meta_components", {}).items():
                sig.score_components[k] = v

            # risk gate FIRST — blocked beats scored
            if sig.risk_flags:
                sig.verdict = "BLOCKED"
                self.bus.publish(BusEvent(
                    "risk", "engine",
                    f"🚫 BLOCKED ${key}: {'+'.join(sig.risk_flags)} @ policy gate",
                ))
                continue
            if sig.score >= 85 and len(sig.sources) >= 2:
                sig.verdict = "ARMED"
            elif sig.score >= 55:
                sig.verdict = "WATCH"
            else:
                sig.verdict = ""
            # ── perceptive-precision gate (Strike 5) ─────────────────────────
            # ARMED must ALSO clear the confidence bar: real tradeable depth,
            # corroborated sources, price alignment, not a concentrated pump.
            # A low-confidence score can still WATCH but never fires.
            conf = getattr(sig, "confidence", None)
            if sig.verdict == "ARMED" and (conf is None or conf < self.MIN_CONFIDENCE_ARMED):
                sig.verdict = "WATCH"      # demote — insufficient confidence to arm
            # regime hard-caps: a SELL-OFF regime never arms (momentum bleeding)
            if sig.verdict == "ARMED" and getattr(sig, "regime", "") == "SELL-OFF":
                sig.verdict = "WATCH"
            # concentration risk → flag (never silently ignore a 90% single-pool)
            dom = getattr(sig, "top_dominance", None)
            if dom is not None and dom > 0.8 and "CONCENTRATED" not in sig.risk_flags:
                sig.risk_flags.append("CONCENTRATED")
                self.bus.publish(BusEvent(
                    "risk", "engine",
                    f"⚠️ ${key} top-pool {dom*100:.0f}% of depth — CONCENTRATED risk"))
            # ── Strike 4: velocity-gated verdicts ──────────────────────────
            # buy pressure (m5 momentum, 0-100) can promote WATCH→ARMED and
            # heavy sell pressure can demote ARMED→WATCH. velocity is None
            # when flow data is insufficient — fall back to pure score.
            vel = getattr(sig, "_meta_components", {}).get("velocity")
            if vel is not None:
                if sig.verdict == "WATCH" and vel >= 70 and len(sig.sources) >= 2:
                    sig.verdict = "ARMED"          # momentum-promote
                elif sig.verdict == "ARMED" and vel < 30:
                    sig.verdict = "WATCH"          # sell-pressure demote
            if sig.verdict:
                self.bus.publish(BusEvent(
                    "score", "engine",
                    f"${key} composite {sig.score} · verdict {sig.verdict}",
                ))

    def top(self, n: int = 5) -> list[TokenSignal]:
        return sorted(self.tokens.values(), key=lambda s: -s.score)[:n]
