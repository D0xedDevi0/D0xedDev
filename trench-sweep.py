#!/usr/bin/env python3
"""Sweep X timelines of Base chad accounts for fresh (<=48h) alpha beats."""
import sys, os, json, time, datetime
sys.path.insert(0, "/opt/data/xcli")
from xcli import XSession, resolve_user_id, normalize_timeline, load_flags

HANDLES = [
    "yuckyducks", "mrsyuckyduck", "0xdeployer", "blknoiz06", "jessepollak",
    "rbthreek", "apex_ether", "PCMedicalist", "MCINTOSHIbot", "BONDED",
    "FRESH", "bankrbot",
]

COOKIE_PATH = "/opt/data/.secrets/x-cookies.json"

def parse_x_time(s):
    # "Wed Aug 20 14:00:00 +0000 2026"
    try:
        return datetime.datetime.strptime(s, "%a %b %d %H:%M:%S %z %Y")
    except Exception:
        return None

def main():
    cookies = json.load(open(COOKIE_PATH))
    xs = XSession(cookies=cookies, guest=False, verbose=False)
    now = datetime.datetime.now(datetime.timezone.utc)
    cutoff = now - datetime.timedelta(hours=48)
    out = {"now_utc": now.isoformat(), "cutoff_utc": cutoff.isoformat(), "accounts": {}}
    for h in HANDLES:
        try:
            uid = resolve_user_id(xs, h)
            code, data = xs.gql("UserTweets", extra_vars={"userId": uid, "count": 40})
            posts = normalize_timeline(data, 60)
            entry = {"user_id": uid, "http": code, "n_fetched": len(posts), "posts": []}
            for p in posts:
                t = parse_x_time(p.get("created_at", ""))
                fresh = t is not None and t >= cutoff
                entry["posts"].append({
                    "id": p.get("id"),
                    "username": p.get("username"),
                    "created_at": p.get("created_at"),
                    "fresh_48h": fresh,
                    "text": (p.get("text") or "")[:500],
                })
            out["accounts"][h] = entry
            print(f"[{h}] uid={uid} http={code} n={len(posts)}", flush=True)
        except Exception as e:
            out["accounts"][h] = {"error": str(e)}
            print(f"[{h}] ERROR {e}", flush=True)
        time.sleep(1.0)
    with open("/opt/data/D0XEDDEV/trench-sweep-raw.json", "w") as f:
        json.dump(out, f, indent=2, ensure_ascii=False)
    # print fresh posts summary
    for h, e in out["accounts"].items():
        fresh = [p for p in e.get("posts", []) if p.get("fresh_48h")]
        print(f"\n=== {h} === fresh={len(fresh)}")
        for p in fresh:
            print(f"  {p['created_at']} | {p['id']} | {p['text'][:140]}")
    print("\nSAVED /opt/data/D0XEDDEV/trench-sweep-raw.json")

if __name__ == "__main__":
    main()
