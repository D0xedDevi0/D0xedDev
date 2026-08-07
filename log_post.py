#!/usr/bin/env python3
import json, datetime

path = '/opt/data/D0XEDDEV/skills/social-engine/data/posted-tweets.json'
with open(path) as f:
    d = json.load(f)

entry = {
    "id": "2084784670173265956",
    "text": "🟦 $7.4B of WBTC just rotated LayerZero → CCIP after the $292M Kelp exploit. Chainlink now settles ~70% of all wrapped BTC. Trust moves slow — then it moves in billion-dollar chunks. Infra rotation is the real meta.",
    "style": "alpha",
    "topic": "WBTC Chainlink migration — $7.4B LayerZero→CCIP after $292M Kelp exploit; CCIP ~70% wrapped BTC market",
    "source": "trench-log watchlist delta (2026-08-04)",
    "manualOverride": True,
    "postedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    "dryRun": False,
    "platformPostIds": {"twitter": "2084784670173265956"}
}
d.append(entry)
with open(path, 'w') as f:
    json.dump(d, f, indent=2)
print('logged, total:', len(d))
