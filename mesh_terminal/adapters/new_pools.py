"""GeckoTerminal new-pool discovery — second discovery source (DexScreener SPOF fix).

Grabs the freshest Base pools from GeckoTerminal's /new_pools endpoint,
emits TokenSignals for anything worth watching. Keyless, free, stdlib-only.

Merge contract: TrendingDiscovery (dexscreener) + NewPoolsDiscovery feed the
same bus; the engine dedupes on address, so both lanes can run together.
"""
from __future__ import annotations

import json
import urllib.request

from .geckoterminal import _get, _pool_to_signal

UA = {"User-Agent": "mesh-terminal/0.1"}

NEW_POOLS_URL = (
    "https://api.geckoterminal.com/api/v2/networks/base/new_pools?page={page}"
)


def fetch_new_pools(limit: int = 20, page: int = 1) -> list:
    """Return raw Gecko pool dicts for the newest Base pools."""
    try:
        req = urllib.request.Request(NEW_POOLS_URL.format(page=page), headers=UA)
        d = json.load(urllib.request.urlopen(req, timeout=10))
    except Exception:
        return []
    return d.get("data", [])[:limit]


class NewPoolsDiscovery:
    def __init__(self, bus, min_liquidity_usd: float = 2_000.0):
        self.bus = bus
        self.min_liquidity_usd = min_liquidity_usd
        self._seen: set[str] = set()

    def discover(self, max_emit: int = 10, with_velocity: bool = True) -> list:
        """Fetch new Base pools, dedupe against previously seen addresses, emit.

        with_velocity: attach buy-pressure velocity (m5 buys/sells) to each
        signal via TokenSignal.score_components['velocity'] metadata.
        """
        from ..schema import TokenSignal, BusEvent
        from .multichain import velocity_from_transactions

        out = []
        for pool in fetch_new_pools():
            rel = pool.get("relationships", {})
            base_rel = rel.get("base_token", {})
            addr = base_rel.get("data", {}).get("id", "")
            # Gecko token ids look like "base_0xabc..."
            if addr.lower().startswith("base_"):
                addr = addr[5:]
            if not addr or addr in self._seen:
                continue

            sig = _pool_to_signal(pool, address=addr)
            if sig is None:
                continue
            self._seen.add(addr)
            liq = sig.liquidity_usd or 0.0
            if liq < self.min_liquidity_usd:
                continue

            if with_velocity:
                vel = velocity_from_transactions(pool.get("attributes", {}).get("transactions"))
                if vel:
                    sig._meta_components = {
                        "velocity": vel["velocity"],
                        "velocity_bias": vel["bias"],
                        "buys_m5": vel["buys_m5"],
                        "sells_m5": vel["sells_m5"],
                    }

            out.append(sig)
            self.bus.publish(BusEvent(
                "ingest", "gecko-new-pools",
                f"${sig.token} fresh pool · liq ${liq:,.0f} · {addr[:8]}…",
            ))
            if len(out) >= max_emit:
                break
        return out
