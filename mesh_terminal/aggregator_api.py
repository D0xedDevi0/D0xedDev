#!/usr/bin/env python3
"""MESH Multi-Chain Aggregator API — public, keyless, stdlib-only.

Serves scored multi-chain token data (Base / Solana / Algorand) from the
MESH Terminal's engine state. Any agent or human can read it.

Routes:
  /health            liveness + version + chains covered
  /chains            per-chain stats (tokens tracked, avg score, risk mix)
  /tokens            all tracked tokens (filters: ?chain=base&min_score=55&limit=50)
  /tokens/<CHAIN>    tokens for one chain
  /score?address=..  live re-fetch + re-score a single address (its chain auto-detected)
  /discovery         machine-readable discovery doc (how to use this API)

Run:  python3 -m mesh_terminal.aggregator_api --port 4025
Data: reads mesh_terminal/data/engine_state.json, refreshed by `cli poll`.
"""
from __future__ import annotations

import argparse
import json
import os
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATE_PATH = os.path.join(BASE_DIR, "mesh_terminal", "data", "engine_state.json")

API_VERSION = "1.1.0"
CHAINS = ["base", "solana", "algorand"]

DISCOVERY_DOC = {
    "name": "MESH Multi-Chain Token Aggregator",
    "version": API_VERSION,
    "description": "Scored multi-chain token market + risk data (Base, Solana, Algorand). "
                   "Powered by D0xedDev MESH Terminal — GeckoTerminal, DexScreener, Vestige sources.",
    "routes": {
        "/health": "liveness + chain coverage",
        "/chains": "per-chain aggregate stats",
        "/tokens?chain=base&min_score=55&limit=50": "scored tokens (filterable)",
        "/score?address=0x..": "single-token live lookup",
        "/wallet": "Bankr execution wallet (UniV3 aggregator funding + live-exec gate)",
    },
    "token_fields": {
        "token": "symbol", "chain": "base|solana|algorand", "address": "on-chain address",
        "price_usd": "float|null", "liquidity_usd": "float|null", "vol24h": "float|null",
        "sources": "data sources that saw this token (cross-validation)",
        "risk_flags": "heuristic risk labels (empty = no signal)",
        "exec_venue": "execution path that can fill this token: aerodrome-cl (MeshExecutor) | uniswap-v3 (Bankr aggregator) | low-liq",
        "top_dex": "dexId of the highest-liquidity pair",
        "score": "0-99 composite opportunity score", "verdict": "ARMED|WATCH|BLOCKED|''",
    },
    "update_cadence": "refreshed on every terminal poll cycle (~30 min)",
    "provider": "api.d0xeddev.com",
    "contact": "@D0xedDevi0",
}


def _load_state() -> dict:
    try:
        with open(STATE_PATH) as f:
            return json.load(f)
    except Exception:
        return {"tokens": []}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):  # quiet
        pass

    def _send(self, code: int, payload: dict):
        body = json.dumps(payload, indent=1).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "public, max-age=60")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urlparse(self.path)
        path, qs = parsed.path, parse_qs(parsed.query)
        state = _load_state()
        tokens = state.get("tokens", [])

        if path == "/health":
            chains_seen = {t.get("chain") for t in tokens}
            return self._send(200, {
                "status": "ok", "version": API_VERSION,
                "tokens_tracked": len(tokens),
                "chains_active": sorted(c for c in chains_seen if c),
                "state_age_s": round(time.time() - state.get("updated", 0)),
                "facilitator_note": "x402-gated premium tier on api.d0xeddev.com",
            })

        if path == "/discovery":
            return self._send(200, DISCOVERY_DOC)

        if path == "/chains":
            stats = {}
            for c in CHAINS:
                ct = [t for t in tokens if t.get("chain") == c]
                scored = [t["score"] for t in ct if isinstance(t.get("score"), (int, float))]
                flagged = [t for t in ct if t.get("risk_flags")]
                stats[c] = {
                    "tracked": len(ct),
                    "avg_score": round(sum(scored) / len(scored), 1) if scored else None,
                    "risk_flagged": len(flagged),
                    "sources": sorted({s for t in ct for s in t.get("sources", [])}),
                }
            return self._send(200, {"chains": stats, "total_tracked": len(tokens)})

        if path.startswith("/tokens"):
            chain = (qs.get("chain") or [None])[0]
            min_score = float((qs.get("min_score") or [0])[0])
            limit = min(int((qs.get("limit") or [100])[0]), 500)
            out = [
                t for t in tokens
                if (chain is None or t.get("chain") == chain)
                and isinstance(t.get("score"), (int, float)) and t["score"] >= min_score
            ]
            out.sort(key=lambda t: t.get("score", 0), reverse=True)
            return self._send(200, {"count": len(out[:limit]), "tokens": out[:limit]})

        if path == "/score":
            addr = (qs.get("address") or [""])[0]
            matches = [t for t in tokens if (t.get("address") or "").lower() == addr.lower()]
            if not matches:
                return self._send(404, {"error": "address not tracked; poll cycle will pick it up if active"})
            return self._send(200, matches[0])

        if path == "/wallet":
            # Bankr execution wallet data point — UniV3 aggregator funding + live-exec gate state.
            try:
                from .adapters.bankr_exec import is_armed, get_wallet_usd
                armed = is_armed()
                bal = get_wallet_usd()
            except Exception:
                armed = False
                bal = None
            return self._send(200, {
                "wallet": "0xf8f96d9801b27046c6fbf662ba3a3b4baa68de83",
                "venue": "bankr-uniswap-aggregator",
                "funded_usd": bal,
                "exec_ready": bool(armed),
                "mode": "LIVE" if armed else "PAPER",
                "note": "Bankr /wallet/swap = multi-venue aggregator (Uniswap V3 + Aerodrome), gas sponsored. Covers non-Aerodrome-depth tokens."
            })

        return self._send(404, {"error": "unknown route", "see": "/discovery"})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=4025)
    args = ap.parse_args()
    srv = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"multi-chain aggregator API on :{args.port}")
    srv.serve_forever()


if __name__ == "__main__":
    main()
