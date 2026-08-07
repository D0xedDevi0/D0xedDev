#!/usr/bin/env python3
"""
og_snapshot.py — DEVIO v2 OG holder snapshot + Merkle claim tree generator

Reads the OLD DEVIO (Clanker) contract on Base L2, enumerates holder balances
at a target block, applies the OG migration rules from tokenomics/DEVIO-v2.md,
and emits a Merkle tree for the d0xed.dev/migrate claim UI.

NO BANKR AUTH REQUIRED — this uses free Base public RPC reads only.

Usage:
  # Dry-run: locate deploy block + enumerate current holders (verify correctness)
  uv run --with pycryptodome --with requests og_snapshot.py dryrun

  # Real snapshot at a specific block (announced >=7d ahead on @D0xedDevi0)
  uv run --with pycryptodome --with requests og_snapshot.py snapshot --block <0x...>

  # Generate Merkle tree + proofs from an existing snapshot JSON
  uv run --with pycryptodome --with requests og_snapshot.py merkle --snapshot snapshot.json

  # Prove a single wallet's claim
  uv run --with pycryptodome --with requests og_snapshot.py prove --snapshot snapshot.json --addr 0x...

Rules (from DEVIO-v2.md §5):
  - Pool: 4,500,000,000 DEVIO (30% of 15B vesting)
  - Proportional to old balance share of total supply
  - Per-wallet cap: 2% of claim pool = 90,000,000 DEVIO
  - Admin wallet (Cody) EXCLUDED — gets team allocation separately
  - Old token NOT burned; migration voluntary

Author: D0xedDev (Devio) — Hermes-generated, human-verified.
"""
import json
import sys
import time
import argparse
from collections import defaultdict

import requests
from Crypto.Hash import keccak

RPC = "https://mainnet.base.org"
OLD_DEVIO = "0x1a28785CbD22124007C49473912506cA420100ce".lower()
ADMIN = "0x23129c0472172D75bEd1e6dd061301796760Ecd9".lower()
TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
OG_POOL = 4_500_000_000
PER_WALLET_CAP = 90_000_000  # 2% of OG pool
TOTAL_SUPPLY = 100_000_000_000  # old DEVIO total supply for share calc


def k256(b: bytes) -> bytes:
    h = keccak.new(digest_bits=256)
    h.update(b)
    return h.digest()


def rpc(method: str, params: list, retries=4):
    for attempt in range(retries):
        try:
            r = requests.post(RPC, json={"jsonrpc": "2.0", "id": 1, "method": method, "params": params}, timeout=20)
            j = r.json()
            if "error" in j:
                # rate limit / busy
                if j["error"].get("code") in (-32005, -32000, -32603):
                    time.sleep(1.5 * (attempt + 1))
                    continue
                raise RuntimeError(f"RPC error: {j['error']}")
            return j.get("result")
        except requests.RequestException:
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"RPC failed after {retries} retries: {method}")


def hex_to_int(h):
    return int(h, 16)


def current_block():
    return hex_to_int(rpc("eth_blockNumber", []))


def get_logs(from_block: int, to_block: int, address=OLD_DEVIO, topic=TRANSFER_TOPIC):
    return rpc("eth_getLogs", [{
        "address": address,
        "topics": [topic],
        "fromBlock": hex(from_block),
        "toBlock": hex(to_block),
    }])


def enumerate_transfers(from_block: int, to_block: int, chunk=5_000):
    """Walk Transfer events in chunks, return raw log list."""
    logs = []
    b = from_block
    while b <= to_block:
        end = min(b + chunk - 1, to_block)
        try:
            res = get_logs(b, end)
            if res:
                logs.extend(res)
        except RuntimeError as e:
            print(f"  ! chunk {b}-{end} failed: {e}", file=sys.stderr)
        b = end + 1
    return logs


def decode_transfer(log):
    """Return (from, to, value) from a Transfer log."""
    topics = log["topics"]
    frm = "0x" + topics[1][26:]
    to = "0x" + topics[2][26:]
    val = hex_to_int(log["data"])
    return frm.lower(), to.lower(), val


def compute_balances(logs):
    bal = defaultdict(int)
    for log in logs:
        frm, to, val = decode_transfer(log)
        if frm != "0x0000000000000000000000000000000000000000":
            bal[frm] -= val
        bal[to] += val
    # drop zero/negative
    return {a: v for a, v in bal.items() if v > 0}


def locate_deploy_block(guess_lo=6_000_000, guess_hi=None):
    """Binary search the first block with a Transfer event (deploy-ish)."""
    if guess_hi is None:
        guess_hi = current_block()
    # find an upper bound with events
    print(f"  locating deploy block between {guess_lo} and {guess_hi}...")
    lo, hi = guess_lo, guess_hi
    # first confirm events exist at hi
    # binary search for first block where a Transfer appears
    first = None
    while lo <= hi:
        mid = (lo + hi) // 2
        res = get_logs(mid, mid)
        if res:
            first = mid
            hi = mid - 1
        else:
            lo = mid + 1
    return first


def apply_og_rules(balances):
    """Apply migration math. Returns dict addr -> claimable (in whole DEVIO)."""
    total_holding = sum(balances.values())
    claims = {}
    for addr, bal in balances.items():
        if addr == ADMIN:
            continue  # admin excluded from OG pool
        share = bal / TOTAL_SUPPLY
        claimable = share * OG_POOL
        claimable = min(claimable, PER_WALLET_CAP)
        claimable = int(claimable)
        if claimable > 0:
            claims[addr] = claimable
    return claims


def build_merkle(claims: dict):
    """Standard Merkle (sorted pairs). leaves = keccak(idx, addr, amount)."""
    addrs = sorted(claims.keys(), key=lambda a: a.lower())
    leaves = {}
    nodes = []
    for i, addr in enumerate(addrs):
        amt = claims[addr]
        leaf = k256(i.to_bytes(32, "big") + bytes.fromhex(addr[2:]) + amt.to_bytes(32, "big"))
        leaves[addr] = {"index": i, "amount": amt, "leaf": leaf.hex()}
        nodes.append(leaf)
    tree = nodes[:]
    layers = [tree]
    while len(tree) > 1:
        nxt = []
        for i in range(0, len(tree), 2):
            left = tree[i]
            right = tree[i + 1] if i + 1 < len(tree) else tree[i]
            nxt.append(k256(left + right))
        tree = nxt
        layers.append(tree)
    root = tree[0].hex() if tree else k256(b"").hex()
    return root, layers, leaves, addrs


def merkle_proof(layers, index):
    proof = []
    idx = index
    for layer in layers[:-1]:
        sibling_idx = idx ^ 1
        if sibling_idx < len(layer):
            proof.append(layer[sibling_idx].hex())
        idx //= 2
    return proof


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd")
    sub.add_parser("dryrun")
    sp = sub.add_parser("snapshot")
    sp.add_argument("--block", required=True, help="snapshot block (0x... or decimal)")
    sp.add_argument("--from-block", default=None, help="scan start (default: auto-locate deploy)")
    mp = sub.add_parser("merkle")
    mp.add_argument("--snapshot", required=True)
    pp = sub.add_parser("prove")
    pp.add_argument("--snapshot", required=True)
    pp.add_argument("--addr", required=True)
    args = ap.parse_args()

    if args.cmd == "dryrun":
        print("=== DRY RUN: enumerate current holders via live Base RPC ===")
        cur = current_block()
        print(f"  current block: {cur} (0x{cur:x})")
        dep = locate_deploy_block(guess_lo=6_000_000, guess_hi=cur)
        print(f"  first Transfer block: {dep} (0x{dep:x})")
        print(f"  scanning transfers {dep}..{cur} (chunked)...")
        logs = enumerate_transfers(dep, cur, chunk=5_000)
        print(f"  raw Transfer logs: {len(logs)}")
        balances = compute_balances(logs)
        print(f"  holders (bal>0): {len(balances)}")
        claims = apply_og_rules(balances)
        print(f"  OG claimants (excl admin, post-cap): {len(claims)}")
        total_claim = sum(claims.values())
        print(f"  total claimable DEVIO: {total_claim:,} (pool cap {OG_POOL:,})")
        admin_bal = balances.get(ADMIN, 0)
        print(f"  admin balance (excluded): {admin_bal:,}")
        # sanity: does total claim stay within pool?
        if total_claim > OG_POOL:
            print("  !! WARNING: claims exceed pool — cap not applied correctly")
        else:
            print("  OK: claims within pool")
        print("  sample claimants:")
        for a in list(claims)[:5]:
            print(f"    {a}: {claims[a]:,}")
        return

    if args.cmd == "snapshot":
        block = args.block
        if block.startswith("0x"):
            block = hex_to_int(block)
        else:
            block = int(block)
        print(f"=== SNAPSHOT at block {block} (0x{block:x}) ===")
        # Enumerate from deploy to snapshot block
        dep = locate_deploy_block(guess_lo=6_000_000, guess_hi=block)
        logs = enumerate_transfers(dep, block, chunk=5_000)
        balances = compute_balances(logs)
        claims = apply_og_rules(balances)
        snap = {
            "snapshotBlock": block,
            "snapshotBlockHex": hex(block),
            "contract": OLD_DEVIO,
            "adminExcluded": ADMIN,
            "ogPool": OG_POOL,
            "perWalletCap": PER_WALLET_CAP,
            "totalSupply": TOTAL_SUPPLY,
            "holderCount": len(balances),
            "claimantCount": len(claims),
            "totalClaimable": sum(claims.values()),
            "claims": claims,
            "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        }
        out = "snapshot.json"
        with open(out, "w") as f:
            json.dump(snap, f, indent=2)
        print(f"  wrote {out}: {len(claims)} claimants, {sum(claims.values()):,} DEVIO")
        # auto-build merkle
        root, layers, leaves, addrs = build_merkle(claims)
        mt = {"root": root, "leaves": leaves, "orderedAddrs": addrs}
        with open("merkle.json", "w") as f:
            json.dump(mt, f, indent=2)
        print(f"  wrote merkle.json: root {root[:16]}...")
        return

    if args.cmd == "merkle":
        snap = json.load(open(args.snapshot))
        claims = snap["claims"]
        root, layers, leaves, addrs = build_merkle(claims)
        mt = {"root": root, "leaves": leaves, "orderedAddrs": addrs}
        with open("merkle.json", "w") as f:
            json.dump(mt, f, indent=2)
        print(f"  Merkle root: {root}")
        print(f"  wrote merkle.json ({len(addrs)} leaves)")
        return

    if args.cmd == "prove":
        snap = json.load(open(args.snapshot))
        mt = json.load(open("merkle.json"))
        addr = args.addr.lower()
        if addr not in mt["leaves"]:
            print(f"  {addr} NOT in claim set")
            return
        leaf_info = mt["leaves"][addr]
        idx = leaf_info["index"]
        proof = merkle_proof(mt["layers"] if "layers" in mt else None, idx)
        # rebuild layers if missing
        if "layers" not in mt:
            _, layers, _, _ = build_merkle(snap["claims"])
            proof = merkle_proof(layers, idx)
        print(f"  addr: {addr}")
        print(f"  index: {idx}")
        print(f"  amount: {leaf_info['amount']:,}")
        print(f"  proof: {proof}")
        return

    ap.print_help()


if __name__ == "__main__":
    main()
