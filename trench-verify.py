#!/usr/bin/env python3
"""Verify tweet IDs via guest read: extract author handle, rest_id, created_at, text."""
import sys, json
sys.path.insert(0, "/opt/data/xcli")
from xcli import XSession

IDS = [
    "2090885889702703487",  # Grok has money (bankrbot)
    "2090879402502705562",  # holy shit grok has money (0xdeployer)
    "2090875835771240851",  # roadmap assets (bankrbot)
    "2091108611510673426",  # ratspeak token portal
    "2090802918714962116",  # AgentOS leaderboard
    "2090890140956938676",  # jesse every token listed
    "2090942918483963972",  # jesse share projects listing
    "2090888178794209303",  # blknoiz bullied CEXes
    "2091163158924644654",  # rbthreek failed experiment
    "2090913491209126349",  # rbthreek gKAI airdrop
    "2091177711955771699",  # rbthreek airdrop or stfu
    "2091205175335669846",  # SIBYL dark horse
    "2091051168076075099",  # SIBYL 150 teams
    "2091194847852191845",  # echulshin Seal agent
    "2090531404149088534",  # 0xdeployer 80k LLM credits
    "2090928013948989454",  # jacek0x 10k bet
    "2091154305864667313",  # rbthreek GrailCo 7 figures
    "2090928802029596891",  # bankr szn (bankrbot)
]

def find_screen_name(o):
    if isinstance(o, dict):
        if o.get("__typename") == "User" and isinstance(o.get("legacy"), dict) and o["legacy"].get("screen_name"):
            return o["legacy"]["screen_name"]
        for v in o.values():
            r = find_screen_name(v)
            if r: return r
    elif isinstance(o, list):
        for v in o:
            r = find_screen_name(v)
            if r: return r
    return None

def find_legacy(o):
    if isinstance(o, dict):
        if o.get("__typename") == "Tweet" and isinstance(o.get("legacy"), dict):
            return o["legacy"]
        for v in o.values():
            r = find_legacy(v)
            if r: return r
    elif isinstance(o, list):
        for v in o:
            r = find_legacy(v)
            if r: return r
    return None

xs = XSession(guest=True, verbose=False)
results = []
for tid in IDS:
    code, data = xs.gql("TweetResultByRestId", extra_vars={"tweetId": tid, "withCommunity": False, "includePromotedContent": False, "withVoice": False})
    author = find_screen_name(data)
    legacy = find_legacy(data)
    entry = {"id": tid, "http": code, "author": author}
    if legacy:
        entry["created_at"] = legacy.get("created_at")
        entry["text"] = (legacy.get("full_text") or "")[:400]
    else:
        entry["note"] = "no legacy (deleted/private?)"
    results.append(entry)
    print(f"\n=== {tid} | http={code} | @{author} ===")
    if legacy:
        print(f"  {legacy.get('created_at')}")
        print(f"  {(legacy.get('full_text') or '')[:400]}")

json.dump(results, open("/opt/data/D0XEDDEV/trench-sweep-verify.json","w"), indent=2, ensure_ascii=False)
print("\nSAVED verify json")
