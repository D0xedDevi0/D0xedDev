"""Bankr execution adapter — REAL quotes, PAPER fills only.

Phase 1 rails: /wallet/swap-quote gives live aggregated pricing; the swap
endpoint stays locked behind the policy engine until explicitly promoted.
"""
from __future__ import annotations

import json
import time
import urllib.request
from pathlib import Path

from ..schema import BusEvent

WETH = "0x4200000000000000000000000000000000000006"
KEY_FILE = Path("/opt/data/.bankr-api-key")
API = "https://api.bankr.bot/wallet/swap-quote"


def _key() -> str:
    return KEY_FILE.read_text().strip()


def get_quote(from_token: str, to_token: str, amount: str,
              chain: str = "base", slippage_bps: int = 300) -> dict | None:
    """Live swap quote from the Bankr aggregator."""
    body = {
        "fromChain": chain, "toChain": chain,
        "fromToken": from_token, "toToken": to_token,
        "amount": amount, "slippageBps": slippage_bps,
    }
    try:
        req = urllib.request.Request(
            API, data=json.dumps(body).encode(),
            headers={"X-API-Key": _key(), "Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.load(r)
    except Exception:
        return None


class BankrExecutor:
    """Quote-real, fill-paper. The swap call exists but is never fired here."""

    def __init__(self, bus):
        self.bus = bus

    def quote_and_paper_fill(self, sig) -> dict | None:
        """For an ARMED signal: real quote → simulated fill at the quoted price."""
        if not sig.address:
            return None
        q = get_quote(WETH, sig.address, "0.01")
        if q is None or "to" not in q:
            self.bus.publish(BusEvent("exec", "bankr", f"${sig.token} quote unavailable"))
            return None
        buy_amt = float(q["to"]["formattedAmount"])
        usd = float(q.get("from", {}).get("usdValue", 0))
        fill = {
            "token": sig.token,
            "side": "BUY",
            "size_usd": round(usd, 2),
            "buy_amount": round(buy_amt, 4),
            "px": q.get("buyTokenPriceUsd"),
            "price_impact_bps": q.get("priceImpactBps"),
            "slippage_bps": q.get("slippageBps"),
            "quote_id": q.get("quoteId"),
            "mode": "PAPER ◉",
            "ts": time.time(),
        }
        self.bus.publish(BusEvent(
            "exec", "bankr",
            f"PAPER FILL ${sig.token}: $24.60 → {fill['buy_amount']:,.0f} @ "
            f"impact {q.get('priceImpactBps')}bps · quote {q.get('quoteId', '')[:8]}…",
        ))
        return fill
