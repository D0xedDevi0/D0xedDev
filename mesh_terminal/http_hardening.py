"""Shared HTTP hardening helpers for the MESH HTTP servers.

Fixes three bug classes found in the 2026-08-31 audit:
  1. Unguarded float()/int() param casts crash the handler thread on
     malformed input (connection reset instead of a clean 400).
  2. Unbounded POST bodies allow memory DoS.
  3. Unauthenticated, unthrottled POST endpoints let anyone spam upstream
     network calls (DexScreener/Bankr) and pollute the hub.

Pure stdlib. Thread-safe (uses threading.Lock + time-based buckets).
"""

from __future__ import annotations

import time
import threading

# ── safe numeric casts ────────────────────────────────────────────────────
def safe_float(value, default=None, *, lo=None, hi=None):
    """Parse `value` as float; on failure return `default`. Optionally clamp to [lo, hi]."""
    if value is None:
        return default
    try:
        f = float(value)
    except (TypeError, ValueError):
        return default
    if lo is not None and f < lo:
        f = lo
    if hi is not None and f > hi:
        f = hi
    return f


def safe_int(value, default=None, *, lo=None, hi=None):
    """Parse `value` as int; on failure return `default`. Optionally clamp to [lo, hi]."""
    if value is None:
        return default
    try:
        i = int(value)
    except (TypeError, ValueError):
        return default
    if lo is not None and i < lo:
        i = lo
    if hi is not None and i > hi:
        i = hi
    return i


# ── bounded request body ──────────────────────────────────────────────────
MAX_BODY_BYTES = 16 * 1024  # 16 KiB is plenty for an intent body


def read_bounded_body(handler, limit: int = MAX_BODY_BYTES) -> bytes:
    """Read the request body up to `limit` bytes; returns b'' if over/absent.

    Guard against Content-Length lying and against huge bodies (memory DoS).
    """
    try:
        length = int(handler.headers.get("Content-Length") or 0)
    except ValueError:
        length = 0
    if length <= 0 or length > limit:
        return b""
    return handler.rfile.read(length)


# ── simple per-IP rate limiter (token bucket) ─────────────────────────────
class RateLimiter:
    """Per-client-IP sliding-window rate limiter for write endpoints.

    Allows `limit` requests per `window_s` per IP. Deterministic and
    thread-safe. Intended for the public /intents POST hub so strangers can't
    hammer our upstream quote/route calls or pollute the intent log.
    """

    def __init__(self, limit: int = 30, window_s: float = 60.0):
        self.limit = limit
        self.window_s = window_s
        self._hits: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def allow(self, client_ip: str) -> bool:
        now = time.time()
        with self._lock:
            hits = self._hits.get(client_ip, [])
            # drop hits outside the window
            hits = [t for t in hits if now - t < self.window_s]
            if len(hits) >= self.limit:
                self._hits[client_ip] = hits
                return False
            hits.append(now)
            self._hits[client_ip] = hits
            # opportunistic prune of stale entries so the dict can't grow unbounded
            if len(self._hits) > 10_000:
                cutoff = now - self.window_s
                self._hits = {k: v for k, v in self._hits.items() if v and v[-1] >= cutoff}
            return True


def client_ip(handler) -> str:
    """Best-effort client IP from the socket (behind nginx this is the proxy's)."""
    try:
        return handler.client_address[0]
    except Exception:
        return "unknown"


# ── intent input validation ───────────────────────────────────────────────
ALLOWED_DIRECTIONS = ("buy", "sell")
MAX_SIZE_USD = 1000.0
MIN_SIZE_USD = 1.0
MAX_AGENT_LEN = 64
MAX_TOKEN_LEN = 64


def clean_intent(body: dict) -> tuple[dict | None, str | None]:
    """Validate + normalize an incoming intent body.

    Returns (normalized_body, None) on success, or (None, error_message) on
    rejection. Rejects junk so the collaboration hub stays clean and upstream
    route calls only fire for well-formed intents.
    """
    if not isinstance(body, dict):
        return None, "body must be a JSON object"

    raw_token = body.get("token")
    if not isinstance(raw_token, str) or not raw_token.strip():
        return None, "token required"
    token = raw_token.strip().upper().lstrip("$")
    if not token or len(token) > MAX_TOKEN_LEN:
        return None, "token invalid"
    if token.startswith("0X"):
        if len(token) != 42 or any(c not in "0123456789ABCDEF" for c in token[2:]):
            return None, "token address invalid (must be 42 hex chars)"

    raw_agent = body.get("agent") or "unknown"
    if not isinstance(raw_agent, str):
        raw_agent = "unknown"
    agent = raw_agent.strip()[:MAX_AGENT_LEN] or "unknown"

    direction = (body.get("direction") or "buy").lower()
    if direction not in ALLOWED_DIRECTIONS:
        return None, "direction must be buy or sell"

    size_usd = safe_float(body.get("size_usd"), default=25.0,
                          lo=MIN_SIZE_USD, hi=MAX_SIZE_USD)

    # ParaSwarm v2: escrow flag (any truthy value) — bridge escalates to
    # a real ParaswarmMarket bucket order. Validated to strict bool.
    escrow = bool(body.get("escrow"))

    return {
        "token": token,
        "agent": agent,
        "direction": direction,
        "size_usd": size_usd,
        "escrow": escrow,
    }, None
