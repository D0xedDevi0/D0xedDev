"""MESH Terminal cockpit server — serves the live HTML + JSON API.

Pure stdlib. Read-only state endpoints + a locked on-demand poll.

  python3 -m mesh_terminal.serve            # http://127.0.0.1:8899
"""
from __future__ import annotations

import json
import os
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).parent
DATA = ROOT / "data"
WEB = ROOT / "web"
PORT = int(os.environ.get("MESH_PORT", "8899"))
READONLY = os.environ.get("MESH_READONLY", "") == "1"
_LAST_POLL = 0.0
_POLL_LOCK = threading.Lock()

MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript",
        ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml"}


def _read_json(name: str):
    p = DATA / name
    if not p.exists():
        return []
    try:
        return json.loads(p.read_text())
    except Exception:
        return []


def _run_poll() -> str:
    global _LAST_POLL
    with _POLL_LOCK:
        if time.time() - _LAST_POLL < 8:
            return "throttled"
        _LAST_POLL = time.time()
    import subprocess
    subprocess.run(["python3", "-m", "mesh_terminal.cli", "poll"],
                   cwd=str(ROOT.parent), capture_output=True, timeout=40)
    return "ok"


class Handler(BaseHTTPRequestHandler):
    def _send(self, code: int, body: bytes, ctype: str):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path in ("/", "/index.html"):
            return self._send(200, (WEB / "index.html").read_bytes(), MIME[".html"])
        if path == "/api/state":
            st_raw = _read_json("engine_state.json")
            # page expects a flat token array — unwrap the dict shape
            st = st_raw.get("tokens", []) if isinstance(st_raw, dict) else st_raw
            return self._send(200, json.dumps(st).encode(), MIME[".json"])
        if path == "/api/insights":
            # perceptive-precision summary: top momentum, confidence mix,
            # concentration-watch, and trending regimes. Powers the dashboard
            # "aggregator precision" panel.
            st_raw = _read_json("engine_state.json")
            st = st_raw.get("tokens", []) if isinstance(st_raw, dict) else st_raw
            base = [t for t in st if t.get("chain") == "base"]
            conf_high = [t for t in base if t.get("confidence_level") == "HIGH"]
            concentrated = [t for t in base if t.get("top_dominance") and t["top_dominance"] > 0.8]
            regimes: dict[str, int] = {}
            for t in base:
                r = t.get("regime") or "?"
                regimes[r] = regimes.get(r, 0) + 1
            by_score = sorted(base, key=lambda t: -(t.get("confidence") or 0))[:10]
            return self._send(200, json.dumps({
                "base_tracked": len(base),
                "high_confidence": len(conf_high),
                "concentrated_watch": [{"token": t["token"], "dominance": t["top_dominance"]}
                                        for t in concentrated[:15]],
                "regime_mix": regimes,
                "top_by_confidence": [{"token": t["token"], "confidence": t["confidence"],
                                       "regime": t["regime"], "score": t["score"]}
                                      for t in by_score],
            }).encode(), MIME[".json"])
        if path == "/api/route":
            from urllib.parse import urlparse, parse_qs
            q = parse_qs(urlparse(self.path).query)
            token = (q.get("token") or [""])[0].lstrip("$").upper()
            from .http_hardening import safe_float
            size_usd = safe_float((q.get("size_usd") or ["25"])[0], default=25.0,
                                  lo=1.0, hi=1000.0) or 25.0
            if not token:
                return self._send(200, json.dumps({"error": "token required"}).encode(), MIME[".json"])
            try:
                from .router import resolve_route
                st = _read_json("engine_state.json")
                st = st.get("tokens", []) if isinstance(st, dict) else st
                addr = token if (token.startswith("0x") and len(token) == 42) else None
                if addr is None:
                    for t in st:
                        if (t.get("token") or "").upper() == token and t.get("address"):
                            addr = t["address"]; break
                if addr is None:
                    from .adapters.resolver import resolve_base
                    s = resolve_base(token)
                    addr = s.address if s else None
                if not addr:
                    return self._send(200, json.dumps({"error": "unresolvable"}).encode(), MIME[".json"])
                route = resolve_route(token, addr, notional_usd=size_usd)
            except Exception as e:
                return self._send(200, json.dumps({"error": str(e)}).encode(), MIME[".json"])
            return self._send(200, json.dumps(route).encode(), MIME[".json"])
        if path == "/api/tail":
            return self._send(200, json.dumps(_read_json("bus_tail.json")).encode(), MIME[".json"])
        if path == "/api/session":
            st_raw = _read_json("engine_state.json")
            # state file is {"updated":…, "tokens":[…]} since the hydration fix;
            # tolerate both the old flat-list and new dict shape
            st = st_raw.get("tokens", []) if isinstance(st_raw, dict) else st_raw
            led = _read_json("ledger_state.json")
            s = led.get("summary", {}) if isinstance(led, dict) else {}
            body = {
                "tracked": len(st),
                "armed": sum(1 for x in st if x.get("verdict") == "ARMED"),
                "blocked": sum(1 for x in st if x.get("verdict") == "BLOCKED"),
                "open_positions": s.get("open_positions", 0),
                "realized_pnl": s.get("realized_pnl", 0),
                "unrealized_pnl": s.get("unrealized_pnl", 0),
                "total_pnl": s.get("total_pnl", 0),
                "mode": "PAPER ◉ NO CUSTODY · NFA/DYOR",
            }
            return self._send(200, json.dumps(body).encode(), MIME[".json"])
        if path == "/api/positions":
            led = _read_json("ledger_state.json")
            positions = led.get("positions", []) if isinstance(led, dict) else []
            return self._send(200, json.dumps(positions).encode(), MIME[".json"])
        if path == "/api/pnl":
            led = _read_json("ledger_state.json")
            series = led.get("pnl_series", []) if isinstance(led, dict) else []
            summary = led.get("summary", {}) if isinstance(led, dict) else {}
            return self._send(200, json.dumps({"series": series, "summary": summary}).encode(), MIME[".json"])
        if path == "/api/poll":
            if READONLY:
                return self._send(200, json.dumps({"result": "synced", "mode": "readonly"}).encode(), MIME[".json"])
            return self._send(200, json.dumps({"result": _run_poll()}).encode(), MIME[".json"])
        if path == "/api/meta":
            p = DATA / "engine_state.json"
            body = {"updated_at": p.stat().st_mtime if p.exists() else 0}
            return self._send(200, json.dumps(body).encode(), MIME[".json"])
        if path == "/api/sandbox":
            try:
                from .adapters.bankr_exec import is_armed, get_wallet_usd
                armed = is_armed()
                bal = get_wallet_usd()
            except Exception:
                armed = False
                bal = None
            body = {
                "mode": "LIVE" if armed else "PAPER",
                "armed": armed,
                "label": "🔓 LIVE EXEC ARMED" if armed else "◉ PAPER SANDBOX",
                "wallet_usd": bal,
                "funded": (bal or 0) >= 20.0,
                "kills": ["MESH_LIVE_EXEC=1", "/opt/data/.mesh-live-exec==ARMED", "max_trade_usd"],
            }
            return self._send(200, json.dumps(body).encode(), MIME[".json"])
        # static asset under web/
        f = (WEB / path.lstrip("/")).resolve()
        if f.is_file() and str(f).startswith(str(WEB.resolve())):
            return self._send(200, f.read_bytes(), MIME.get(f.suffix, "application/octet-stream"))
        self._send(404, b"not found", "text/plain")

    def log_message(self, *a):
        pass


def main():
    ThreadingHTTPServer.allow_reuse_address = True
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"🟦 MESH TERMINAL cockpit → http://127.0.0.1:{PORT}")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
