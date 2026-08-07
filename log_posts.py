#!/usr/bin/env python3
import json

path = '/opt/data/D0XEDDEV/skills/social-engine/data/posted-tweets.json'
with open(path, 'r', encoding='utf-8') as f:
    data = json.load(f)

new_entries = [
    {
        "id": "2085729761364730219",
        "text": "🟦 $8.4B in spot BTC trading happened in July. $4.2B of it settled on Base.\n\nHalf of all BTC spot volume is now onchain on the L2 ppl said was dead. Base gas: 0.006 gwei. SOL: $73.76. The machine economy is the leanest margin trade in crypto.\n\nvia @base\nhttps://x.com/base/status/2085715756549820469",
        "style": "alpha",
        "topic": "Base BTC spot volume — $8.4B July spot BTC, $4.2B (50%) settled on Base; live stats SOL $73.76, Base gas 0.006 gwei",
        "source": "alpha-cron",
        "manualOverride": False,
        "postedAt": "2026-08-07T14:04:31.000Z",
        "dryRun": False,
        "platformPostIds": {"x": "2085729761364730219"},
        "qualityNote": "LIVE per POST response. API text shows t.co URL duplicated at end (cosmetic). Read verification blocked: credits depleted."
    },
    {
        "id": "2085730040768237642",
        "text": "🟦 Browser Use Cloud now takes x402. Your agent pays per task in USDC — no signup, no credit card, no API key. Wallet is the account. Setup in 30s.\n\nThis is the missing piece: browser automation as an on-demand service any agent can buy. The web is becoming headless and agents",
        "style": "alpha",
        "topic": "Browser Use Cloud x402 — agents pay per task in USDC, no signup/API key; wallet is the account (Coinbase x Browser Use)",
        "source": "alpha-cron",
        "manualOverride": False,
        "postedAt": "2026-08-07T14:05:00.000Z",
        "dryRun": False,
        "platformPostIds": {"x": "2085730040768237642"},
        "qualityNote": "LIVE per POST response but TRUNCATED mid-sentence at '...headless and agents'. Needs delete+repost. Delete blocked: credits depleted."
    }
]

data = new_entries + data
with open(path, 'w', encoding='utf-8') as f:
    json.dump(data, f, indent=2, ensure_ascii=False)
    f.write('\n')

print('OK, total entries:', len(data))
