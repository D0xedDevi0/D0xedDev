import json, sys

def main():
    path = sys.argv[1] if len(sys.argv) > 1 else '/opt/data/D0XEDDEV/data/timeline_raw.json'
    with open(path) as f:
        d = json.load(f)
    data = d.get('data')
    if isinstance(data, dict):
        data = data.get('data', [])
    for t in (data or []):
        if isinstance(t, dict):
            text = t.get('text', '').replace('\n', ' ')
            print(t.get('created_at', ''), '|', t.get('id', ''), '|', t.get('author_id', ''), '|', text[:140])

if __name__ == '__main__':
    main()