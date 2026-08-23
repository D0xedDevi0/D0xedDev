import json, urllib.request, sys
sigs = sys.argv[1:]
for sig in sigs:
    url = f"https://www.4byte.directory/api/v1/event-signatures/?hex_signature=0x{sig}"
    try:
        with urllib.request.urlopen(url, timeout=20) as r:
            d = json.load(r)
        texts = [x['text_signature'] for x in d.get('results', [])]
        print(f"{sig}: {texts if texts else 'NO MATCH'}")
    except Exception as e:
        print(f"{sig}: ERR {e}")
