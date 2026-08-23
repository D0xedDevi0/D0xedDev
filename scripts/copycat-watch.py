#!/usr/bin/env python3
"""DEVIO Copycat Watch — scans DexScreener for new DEVIO/D0xed lookalikes.
Only reports tokens NOT already in the canonical registry.
"""
import datetime
import json
import sys
import urllib.parse
import urllib.request

REGISTRY = "/opt/data/D0XEDDEV/data/devio-token-registry.json"
SEARCH_TERMS = ["DEVIO", "Devio", "D0xed", "D0XED"]


def load_known(registry_path):
    try:
        with open(registry_path) as f:
            d = json.load(f)
    except Exception as e:
        print(f"  !! could not read registry {registry_path}: {e}", file=sys.stderr)
        return set()
    addrs = set()
    for t in d.get("tokens", []):
        if t.get("contract"):
            addrs.add(t["contract"].lower())
    for c in d.get("knownCopycats", []):
        if c.get("contract"):
            addrs.add(c["contract"].lower())
    return addrs


def search(term):
    url = f"https://api.dexscreener.com/latest/dex/search?q={urllib.parse.quote(term)}"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "devio-copycat-watch/1.0"})
        with urllib.request.urlopen(req, timeout=20) as r:
            data = json.loads(r.read().decode())
    except Exception as e:
        print(f"  !! search '{term}' failed: {e}", file=sys.stderr)
        return []
    out = []
    for p in data.get("pairs", []):
        bt = p.get("baseToken", {})
        addr = bt.get("address", "")
        if not addr:
            continue
        out.append({
            "chain": p.get("chainId"),
            "symbol": bt.get("symbol"),
            "name": bt.get("name"),
            "address": addr,
            "url": p.get("url"),
            "vol24h": (p.get("volume") or {}).get("h24", 0),
        })
    return out


def main():
    known = load_known(REGISTRY)
    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    print(f"=== DEVIO COPYCAT WATCH — {now} ===")
    print(f"known addresses ({len(known)}):")
    for a in sorted(known):
        print(f"  {a}")

    found = []
    for term in SEARCH_TERMS:
        print(f"\n  searching: {term}")
        for p in search(term):
            addr = p["address"].lower()
            if addr in known:
                continue
            found.append(p)
            print(f"  \U0001F4CD COPYCAT: {p['symbol']} / {p['name']} on {p['chain']}")
            print(f"     {addr}")
            print(f"     {p['url']}")

    if not found:
        print("\n\N{WHITE HEAVY CHECK MARK} No new copycats. DEVIO brand clean.")
    else:
        print(f"\n\N{WARNING SIGN} {len(found)} potential copycats found — review and update registry.")


if __name__ == "__main__":
    main()
