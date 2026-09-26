import json, urllib.request, collections, time, sys

ADDR = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
base = f"https://base.blockscout.com/api/v2/addresses/{ADDR}/transactions?filter=to"

items = []
url = base
for page in range(4):
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "curl/8"})
        d = json.load(urllib.request.urlopen(req, timeout=30))
    except Exception as e:
        print("fetch fail page", page, e)
        break
    items += d.get("items", [])
    nxt = d.get("next_page_params")
    if not nxt:
        break
    q = "&".join(f"{k}={v}" for k, v in nxt.items())
    url = base + "&" + q
    time.sleep(1)

print("txs fetched:", len(items))
senders = collections.Counter()
contracts = collections.Counter()
methods = collections.Counter()
now = time.time()
for it in items:
    frm = (it.get("from") or {}).get("hash", "").lower()
    senders[frm] += 1
    if (it.get("from") or {}).get("is_contract"):
        contracts[frm] += 1
    m = it.get("method") or "?"
    methods[m] += 1
    ts = it.get("timestamp")
    if ts and page == 0:
        pass

print("unique senders:", len(senders))
print("CONTRACT senders:", len(contracts), dict(contracts))
print("top methods:", methods.most_common(10))
for s, c in senders.most_common(20):
    print(" ", c, s)

# recency
def age(it):
    from datetime import datetime, timezone
    t = datetime.fromisoformat(it["timestamp"].replace("Z", "+00:00"))
    return (datetime.now(timezone.utc) - t).total_seconds() / 3600
if items:
    print("newest tx age (min):", round(age(items[0]) * 60, 1))
    print("oldest fetched tx age (h):", round(age(items[-1]), 1))
json.dump({"senders": senders.most_common(50), "methods": methods.most_common(20)}, open("/opt/data/D0XEDDEV/data/av_watch_bs.json", "w"), indent=1)
