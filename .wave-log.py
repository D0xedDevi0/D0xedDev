#!/usr/bin/env python3
import json, os

BASE = '/opt/data/D0XEDDEV'
PJSON = os.path.join(BASE, 'skills/social-engine/data/posted-tweets.json')

posts = [
    {
        "id": "2100300441506795565",
        "text": open(os.path.join(BASE, '.wave-post1.txt')).read().strip(),
        "style": "alpha",
        "topic": "Fed hikes 25bps for the first time since 2023 — unanimous, dot plot implies one more in 2026, Warsh abstains from own dot, oil >$100 on Hormuz; BTC 75.5K ETH 2.4K SOL 98",
        "source": "manual-override",
        "manualOverride": True,
        "postedAt": "2026-09-16T19:20:00+00:00",
        "dryRun": False,
        "platformPostIds": {"x": "2100300441506795565"},
    },
    {
        "id": "2100300641222676839",
        "text": open(os.path.join(BASE, '.wave-post2.txt')).read().strip(),
        "style": "alpha",
        "topic": "x402 usage reality check — TRM Labs: most x402 volume is scripts/cron, not agents, self-dealing indistinguishable onchain; 109.6M txns ~ $15M adjusted volume (~14c/call, Visa)",
        "source": "manual-override",
        "manualOverride": True,
        "postedAt": "2026-09-16T19:22:00+00:00",
        "dryRun": False,
        "platformPostIds": {"x": "2100300641222676839"},
    },
]

data = json.load(open(PJSON))
existing = {d.get('id') for d in data}
for p in posts:
    if p['id'] not in existing:
        data.append(p)
json.dump(data, open(PJSON, 'w'), indent=1)
print('posted-tweets.json count:', len(data))
