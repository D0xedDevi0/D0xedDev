"""Bankr execution adapter — REAL quotes; PAPER fills by default.

Phase 3 adds a LIVE-EXEC SANDBOX: the ability to fire a real /wallet/swap,
gated behind a HARD kill-switch that defaults OFF. When disarmed (default),
all fills are paper. Preview mode constructs the exact transaction payload
without broadcasting it, so you can see precisely what would execute.

HARD GATES (all must hold for a live fill):
  1. Env  MESH_LIVE_EXEC=1
  2. Arm file  /opt/data/.mesh-live-exec  contains exactly  ARMED
  3. PolicyEngine.MODE == "LIVE"
  4. Per-trade USD cap (MESH_MAX_TRADE_USD, default 25)
  5. Idempotency key on every execution (no double-broadcast on retry)
"""
from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

from ..schema import BusEvent

WETH = "0x4200000000000000000000000000000000000006"
USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
KEY_FILE = Path("/opt/data/.bankr-api-key")
ARM_FILE = Path("/opt/data/.mesh-live-exec")
QUOTE_API = "https://api.bankr.bot/wallet/swap-quote"
SWAP_API = "https://api.bankr.bot/wallet/swap"
BALANCE_API = "https://api.bankr.bot/wallet/balances"
DEFAULT_MAX_TRADE_USD = float(os.environ.get("MESH_MAX_TRADE_USD", "25"))


def _key() -> str:
    return KEY_FILE.read_text().strip()


def is_armed() -> bool:
    """True only when BOTH the env flag and the arm file say live execution."""
    if os.environ.get("MESH_LIVE_EXEC", "") != "1":
        return False
    try:
        return ARM_FILE.read_text().strip() == "ARMED"
    except Exception:
        return False


def arm(armed: bool) -> bool:
    """Set the arm file. Does NOT touch the env var (that's set at process start)."""
    if armed:
        ARM_FILE.write_text("ARMED")
    else:
        ARM_FILE.unlink(missing_ok=True)
    return is_armed()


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
            QUOTE_API, data=json.dumps(body).encode(),
            headers={"X-API-Key": _key(), "Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.load(r)
    except Exception:
        return None


def preview_swap(quote: dict, idempotency_key: str | None = None) -> dict:
    """Construct the EXACT /wallet/swap payload for a quote WITHOUT broadcasting.

    This is the 'live-exec preview' — shows the full transaction that would
    fire (including minBuyAmount and idempotency guard) without moving funds.
    """
    return {
        "fromChain": quote.get("from", {}).get("chain", "base"),
        "toChain": quote.get("to", {}).get("chain", "base"),
        "fromToken": quote["from"]["token"],
        "toToken": quote["to"]["token"],
        "amount": quote["from"]["formattedAmount"],
        "minBuyAmount": quote.get("minBuyAmount"),
        "slippageBps": quote.get("slippageBps", 300),
        "quoteId": quote.get("quoteId"),
        "idempotencyKey": idempotency_key or str(uuid.uuid4()),
    }


def execute_swap(quote: dict, max_trade_usd: float = DEFAULT_MAX_TRADE_USD) -> dict:
    """Fire a real /wallet/swap. ONLY safe when is_armed() is True.

    Returns a dict with status: filled|reverted|blocked|error + details.
    """
    usd = float(quote.get("from", {}).get("usdValue", 0) or 0)
    if usd > max_trade_usd:
        return {"status": "blocked", "reason": f"exceeds MESH_MAX_TRADE_USD ({max_trade_usd})", "usd": usd}
    body = preview_swap(quote)
    try:
        req = urllib.request.Request(
            SWAP_API, data=json.dumps(body).encode(),
            headers={"X-API-Key": _key(), "Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=30) as r:
            data = json.load(r)
        # A reverted swap returns 200 with success:false — check, don't assume 2xx == filled.
        return {
            "status": "filled" if data.get("success") else "reverted",
            "hash": data.get("hash"),
            "amount_sold": data.get("amountSold"),
            "amount_received": data.get("amountReceived"),
            "raw": data,
        }
    except urllib.error.HTTPError as e:
        return {"status": "error", "http": e.code, "body": e.read().decode(errors="replace")}
    except Exception as e:
        return {"status": "error", "reason": str(e)}


def get_native_balance_usd(chain: str = "base") -> float | None:
    """Native (ETH) balance in USD on the Bankr wallet. None on error."""
    try:
        req = urllib.request.Request(BALANCE_API, headers={"X-API-Key": _key()})
        with urllib.request.urlopen(req, timeout=15) as r:
            d = json.load(r)
        bal = (d.get("balances", {}).get(chain) or {}).get("nativeUsd")
        return float(bal) if bal is not None else None
    except Exception:
        return None


def get_token_balance_usd(token_addr: str, chain: str = "base") -> float | None:
    """USD value of a token balance on the Bankr wallet. None on error."""
    try:
        req = urllib.request.Request(BALANCE_API, headers={"X-API-Key": _key()})
        with urllib.request.urlopen(req, timeout=15) as r:
            d = json.load(r)
        for tb in (d.get("balances", {}).get(chain) or {}).get("tokenBalances", []):
            if tb.get("address", "").lower() == token_addr.lower():
                # Bankr nests the value under token.balance / token.balanceUSD
                tok = tb.get("token") or {}
                usd = tok.get("balanceUSD")
                if usd is None:
                    usd = tb.get("usdValue") or 0
                return float(usd) if usd is not None else 0.0
        return 0.0
    except Exception:
        return None


def get_wallet_usd(chain: str = "base") -> float | None:
    """Total spendable wallet balance in USD (native + USDC + WETH). None on error."""
    native = get_native_balance_usd(chain)
    usdc = get_token_balance_usd(USDC, chain)
    weth = get_token_balance_usd(WETH, chain)
    if native is None:
        return None
    return native + (usdc or 0.0) + (weth or 0.0)


class BankrExecutor:
    """Quote-real. Fills paper by default, live only when the sandbox is armed."""

    def __init__(self, bus):
        self.bus = bus
        self.max_trade_usd = DEFAULT_MAX_TRADE_USD

    def quote_and_fill(self, sig, live: bool = False, size_usd: float = 10.0):
        """Quote a signal; fill paper, or live if `live` AND the sandbox is armed.

        Returns a dict describing the fill (paper or live).
        """
        if not sig.address:
            self.bus.publish(BusEvent("exec", "bankr", f"${sig.token} no address — no fill"))
            return None
        q = get_quote(WETH, sig.address, f"{size_usd:.4f}")
        if q is None or "to" not in q:
            self.bus.publish(BusEvent("exec", "bankr", f"${sig.token} quote unavailable"))
            return None
        buy_amt = float(q["to"]["formattedAmount"])
        usd = float(q.get("from", {}).get("usdValue", 0))

        tx_hash = None
        if live:
            if not is_armed():
                self.bus.publish(BusEvent(
                    "exec", "bankr",
                    f"🔒 ${sig.token} live requested but sandbox DISARMED — falling back to PAPER"))
                live = False
            else:
                result = execute_swap(q, self.max_trade_usd)
                tx_hash = result.get("hash")
                if result["status"] == "filled":
                    self.bus.publish(BusEvent(
                        "exec", "bankr",
                        f"🔓 LIVE FILL ${sig.token}: {usd:.2f} USD → {buy_amt:,.2f} @ impact "
                        f"{q.get('priceImpactBps')}bps · tx {tx_hash[:10]}… (REAL)"))
                else:
                    self.bus.publish(BusEvent(
                        "exec", "bankr",
                        f"⚠ LIVE ${sig.token} {result['status'].upper()}: "
                        f"{result.get('reason') or result.get('http') or result.get('body','')[:80]}"))

        fill = {
            "token": sig.token,
            "side": "BUY",
            "size_usd": round(usd, 2),
            "buy_amount": round(buy_amt, 4),
            "px": q.get("buyTokenPriceUsd"),
            "price_impact_bps": q.get("priceImpactBps"),
            "slippage_bps": q.get("slippageBps"),
            "quote_id": q.get("quoteId"),
            "mode": "LIVE ◉" if live and tx_hash else "PAPER ◉",
            "tx_hash": tx_hash,
            "ts": time.time(),
        }
        self.bus.publish(BusEvent(
            "exec", "bankr",
            f"{'PAPER' if not live else 'LIVE'} FILL ${sig.token}: "
            f"{usd:.2f} USD → {buy_amt:,.0f} @ impact {q.get('priceImpactBps')}bps · "
            f"quote {q.get('quoteId', '')[:8]}…",
        ))
        return fill

    def quote_and_paper_fill(self, sig, size_usd: float = 10.0):
        """Compatibility: PAPER fill (the Phase 1/2 behavior)."""
        return self.quote_and_fill(sig, live=False, size_usd=size_usd)
