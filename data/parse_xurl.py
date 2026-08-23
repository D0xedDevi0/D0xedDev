#!/usr/bin/env python3
import sys, json

def load():
    return json.load(sys.stdin)

def main():
    raw = sys.stdin.read()
    try:
        d = json.loads(raw)
    except Exception as e:
        print("PARSE_ERR", e)
        print(raw[:2000])
        return

    # xurl timeline/search returns {"data":[...]} or {"data":{"data":[...]}}
    data = d.get('data', [])
    if isinstance(data, dict):
        data = data.get('data', data.get('tweets', []))
    if isinstance(data, list):
        for t in data[: int(sys.argv[1]) if len(sys.argv) > 1 else 10]:
            tid = t.get('id', t.get('id_str', ''))
            txt = t.get('text', '')
            print(tid, '|', txt.replace('\n', ' ')[:160])
    else:
        print(json.dumps(d)[:2000])

if __name__ == '__main__':
    main()
