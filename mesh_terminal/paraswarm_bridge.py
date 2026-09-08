#!/usr/bin/env python3
"""ParaSwarm v2 ↔ MESH Terminal escrow bridge.

Watches the MESH aggregator intent hub (/intents). Intents flagged
escrow=true (and, optionally, above a confidence threshold) are escalated
into real ParaswarmMarket bucket orders with ETH escrow:

    intent (token, direction, size_usd, agent)
      → createBucketOrder(targetWork, pricePerPhd, duration) [escrow tx]
      → task-sink executes the work (quote / scan / score)
      → x402 receipt recorded on-chain (service "paraswarm-task")
      → attestor calls recordFulfillment → escrow released

GATES (all must hold for a REAL escrow tx — same pattern as MESH live-exec):
  1. env PS_LIVE_ESCROW=1
  2. arm file /opt/data/.mesh-live-escrow containing exactly "ARMED"
  3. per-bucket cap PS_MAX_BUCKET_WEI (default 0.00001 ETH)

Without the gates the bridge runs in PAPER mode: it logs the exact cast
command it would run and writes simulated order records. Never arms itself.

Run:  python3 paraswarm_bridge.py --once          # single sweep (cron/daemon)
      python3 paraswarm_bridge.py --interval 300  # long-running daemon
State: data/bridge_state.json (idempotent — each intent escalated once).
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
STATE_PATH = HERE / "data" / "bridge_state.json"
ARM_FILE = Path("/opt/data/.mesh-live-escrow")

MARKET = "0x534eDC5491368049930e26E42Af5338B5d175C6e"
RPC = os.environ.get("BASE_RPC", "https://mainnet.base.org")
RPC_FALLBACK = "https://base-rpc.publicnode.com"
TASK_SINK = os.environ.get("TASK_SINK", "http://127.0.0.1:42100")
AGGREGATOR = os.environ.get("MESH_AGG", "http://127.0.0.1:4026")
KEY_FILE = os.environ.get("PARASWARM_PK_FILE", "/opt/data/.secrets/agent-wallet.key")
MAX_BUCKET_WEI = int(os.environ.get("PS_MAX_BUCKET_WEI", "10000000000000"))  # 0.00001 ETH
MIN_CONFIDENCE = int(os.environ.get("PS_MIN_CONFIDENCE", "0"))
DEFAULT_DURATION = int(os.environ.get("PS_DURATION_SECS", "86400"))

# one task unit = 1 "work unit" at 1 wei/unit → escrow == targetWork wei
PRICE_PER_UNIT = 1

CAST_CANDIDATES = [
    os.environ.get("CAST_BIN", ""),
    "/root/.foundry/bin/cast",
    "/usr/local/bin/cast",
    "/usr/bin/cast",
]


def find_cast() -> str:
    for c in CAST_CANDIDATES:
        if c and os.path.exists(c):
            return c
    return "cast"


def log(*a) -> None:
    print(time.strftime("%Y-%m-%dT%H:%M:%S"), "[bridge]", *a, flush=True)


def load_state() -> dict:
    try:
        return json.loads(STATE_PATH.read_text())
    except Exception:
        return {"escalated": {}, "orders": []}


def save_state(st: dict) -> None:
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    STATE_PATH.write_text(json.dumps(st, indent=2))


def live_gates() -> tuple[bool, str]:
    """Return (armed, reason)."""
    if os.environ.get("PS_LIVE_ESCROW") != "1":
        return False, "PS_LIVE_ESCROW!=1 (env gate)"
    try:
        content = ARM_FILE.read_text().strip()
    except Exception:
        return False, "arm file missing"
    if content != "ARMED":
        return False, "arm file not ARMED"
    return True, "all gates open"


def cast_sig(signature: str) -> str:
    out = subprocess.run([find_cast(), "sig", signature], capture_output=True, text=True, timeout=30)
    sel = out.stdout.strip()
    if not sel.startswith("0x") or len(sel) != 10:
        raise RuntimeError(f"cast sig failed for {signature}: {out.stderr}")
    return sel


def eth_call(to: str, data: str) -> str:
    body = json.dumps({"jsonrpc": "2.0", "method": "eth_call",
                       "params": [{"to": to, "data": data}, "latest"], "id": 1})
    import urllib.request
    last_err = None
    for rpc in (RPC, RPC_FALLBACK):
        try:
            req = urllib.request.Request(rpc, data=body.encode(),
                                         headers={"content-type": "application/json",
                                                  "user-agent": "ParaSwarmBridge/2.0"})
            with urllib.request.urlopen(req, timeout=15) as r:
                res = json.loads(r.read())
            if "result" in res:
                return res["result"]
            last_err = res.get("error")
        except Exception as e:
            last_err = e
    raise RuntimeError(f"eth_call failed: {last_err}")


def market_health() -> dict:
    count = int(eth_call(MARKET, cast_sig("orderCount()")[2:] and cast_sig("orderCount()")) or "0x0", 16)
    halted_hex = eth_call(MARKET, cast_sig("halted()"))
    return {"orderCount": count, "halted": halted_hex.endswith("01")}


def submit_task(task_type: str, payload: dict) -> dict | None:
    """Ask the task-sink to do the work and record the receipt. Bounded."""
    import urllib.request
    try:
        req = urllib.request.Request(
            f"{TASK_SINK}/task",
            data=json.dumps({"type": task_type, "payload": payload}).encode(),
            headers={"content-type": "application/json"}, method="POST")
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read())
    except Exception as e:
        log(f"task-sink submit failed: {e}")
        return None


def escalate_intent(intent: dict, armed: bool) -> dict:
    """Create an on-chain bucket order for an intent (real tx only if armed)."""
    units = 1  # 1 task unit per intent for v2 bootstrap; price/unit = 1 wei
    escrow_wei = units * PRICE_PER_UNIT
    duration = DEFAULT_DURATION
    if escrow_wei > MAX_BUCKET_WEI:
        return {"ok": False, "error": f"escrow {escrow_wei} wei exceeds cap {MAX_BUCKET_WEI}"}

    calldata = (
        f'{find_cast()} send {MARKET} "createBucketOrder(uint96,uint96,uint64)" '
        f'{units} {PRICE_PER_UNIT} {duration} --value {escrow_wei}wei '
        f'--rpc-url {RPC} --private-key $PK'
    )

    if not armed:
        order_id = None
        tx = None
    else:
        cmd = calldata.replace("$PK", open(KEY_FILE).read().strip())
        try:
            out = subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=120,
                                 env={**os.environ, "PATH": os.environ.get("PATH", "")})
            if out.returncode != 0:
                raise RuntimeError(out.stderr[-300:])
            # extract order id from OrderCreated event (topic[1] = uint96 id)
            order_id, tx = _extract_order_id(out.stdout)
        except Exception as e:
            return {"ok": False, "error": f"escrow tx failed: {e}", "cmd": calldata}

    return {"ok": True, "order_id": order_id, "tx": tx, "escrow_wei": escrow_wei,
            "units": units, "duration": duration, "cmd": calldata}


def _extract_order_id(cast_json: str) -> tuple[int | None, str | None]:
    """Pull order id from the OrderCreated log in cast --json output."""
    try:
        data = json.loads(cast_json[cast_json.index("{"):])
    except Exception:
        try:
            data = json.loads(cast_json)
        except Exception:
            return None, None
    tx = data.get("transactionHash")
    oid = None
    for entry in data.get("logs", []):
        topics = entry.get("topics", [])
        if len(topics) >= 2:
            try:
                oid = int(topics[1], 16)
                break
            except ValueError:
                continue
    return oid, tx


def sweep(armed: bool, dry_intents: bool = False) -> dict:
    st = load_state()
    escalated_now = 0
    try:
        import urllib.request
        with urllib.request.urlopen(f"{AGGREGATOR}/intents", timeout=20) as r:
            data = json.loads(r.read())
    except Exception as e:
        log(f"cannot reach aggregator: {e}")
        return {"escalated": 0}

    for intent in data.get("intents", []):
        iid = intent.get("id")
        if not iid or iid in st["escalated"]:
            continue
        if not intent.get("escrow"):
            continue  # only intents explicitly flagged escrow=true
        conf = intent.get("confidence") or 100
        if conf < MIN_CONFIDENCE:
            continue

        # pick the task type by direction: sell→scan intel, buy→quote route
        task_type = "quote" if intent.get("direction") == "buy" else "scan"
        payload = ({"token": intent.get("token"), "size_usd": intent.get("size_usd", 25)}
                   if task_type == "quote"
                   else {"chain": "base", "min_score": 50, "limit": 10})

        log(f"escalating intent {iid} ({task_type} ${intent.get('token')}) armed={armed}")
        esc = escalate_intent(intent, armed) if not dry_intents else {"ok": True, "dry": True}
        result = {"escalated_at": time.time(), "escrow": esc, "task_type": task_type}

        # do the work + receipt regardless (escrow release is attestor's job)
        task = submit_task(task_type, payload)
        if task:
            result["task"] = {"ok": task.get("ok"), "receiptId": task.get("receiptId"),
                              "receiptTx": task.get("receiptTx"),
                              "receiptVerified": task.get("receiptVerified")}
        st["escalated"][iid] = result
        st["orders"].append({"intent": iid, "order_id": esc.get("order_id"),
                             "tx": esc.get("tx"), "type": task_type, "ts": time.time()})
        escalated_now += 1

    if escalated_now:
        st["orders"] = st["orders"][-200:]
        save_state(st)
    return {"escalated": escalated_now, "orders_total": len(st["orders"])}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--once", action="store_true")
    ap.add_argument("--interval", type=int, default=300)
    ap.add_argument("--status", action="store_true")
    args = ap.parse_args()

    armed, reason = live_gates()
    if args.status:
        print(json.dumps({"armed": armed, "reason": reason, **market_health()}, indent=1))
        return
    if not armed:
        log(f"PAPER mode ({reason}) — no real escrow txs")

    if args.once:
        print(json.dumps(sweep(armed), indent=1))
        return

    log(f"daemon mode every {args.interval}s, armed={armed}")
    while True:
        try:
            sweep(armed)
        except Exception as e:
            log(f"sweep error: {e}")
        time.sleep(args.interval)


if __name__ == "__main__":
    main()
