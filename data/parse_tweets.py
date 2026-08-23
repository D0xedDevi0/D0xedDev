#!/usr/bin/env python3
"""Parse xurl JSON output from stdin and print concise tweet lines."""
import json, sys

raw = sys.stdin.read()
try:
    d = json.loads(raw)
except Exception as e:
    print("PARSE_ERR:", e)
    print(raw[:2000])
    sys.exit(0)

if "data" not in d:
    print("NO_DATA:", raw[:2000])
    sys.exit(0)

data = d["data"]
if isinstance(data, dict):
    data = [data]
for t in data:
    tid = t.get("id", "?")
    created = t.get("created_at", "")
    text = t.get("text", "")
    # keep author if present
    author = t.get("author_id", "")
    metrics = t.get("public_metrics", {})
    print(f"{tid} | {created} | author={author} | likes={metrics.get('like_count','?')} | {text[:220]}".replace("\n", " "))
