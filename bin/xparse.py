import sys, json
raw = sys.stdin.read()
try:
    d = json.loads(raw)
except Exception as e:
    print("JSON_ERR", e)
    print(raw[:2000])
    sys.exit(1)

mode = sys.argv[1] if len(sys.argv) > 1 else "tweets"

def tweets(obj):
    for t in obj.get("data", []):
        tid = t.get("id_str") or t.get("id")
        txt = t.get("full_text") or t.get("text") or ""
        print(f"{tid} | {txt}")

def search(obj):
    for t in obj.get("data", []):
        tid = t.get("id") or t.get("id_str")
        txt = t.get("text") or ""
        author = t.get("author_id") or ""
        rt = t.get("public_metrics", {})
        print(f"{tid} | author={author} | likes={rt.get('like_count',0)} | {txt}")

if mode == "tweets":
    tweets(d)
elif mode == "search":
    search(d)
else:
    tweets(d)