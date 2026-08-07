#!/usr/bin/env python3
"""Log the alpha post to posted-tweets.json and trench-log.md."""
import json
from datetime import datetime, timezone

TWEET_ID = "2084442562799214605"
TEXT = "🟦😎 Coldcard wave 4: ~1,816 BTC ($114M) swept from 5,200+ addresses since Jul 30. Mar 2021 firmware seeded keys via software RNG, not the chip — reproducible offline. RBF is on, so victims can outbid drainers in the mempool. Multisig safe. via @intangiblecoins"

JSON_PATH = "/opt/data/D0XEDDEV/skills/social-engine/data/posted-tweets.json"
LOG_PATH = "/opt/data/D0XEDDEV/trench-log.md"

entry = {
    "id": TWEET_ID,
    "text": TEXT,
    "style": "alpha",
    "topic": "Coldcard sweep wave 4 — ~1,816 BTC (~$114M) from 5,200+ addresses, Mar 2021 RNG firmware bug, RBF twist",
    "source": "alpha-cron",
    "manualOverride": False,
    "postedAt": datetime.now(timezone.utc).isoformat(),
    "dryRun": False,
    "platformPostIds": {"x": TWEET_ID},
}

# 1) posted-tweets.json — insert before closing bracket
with open(JSON_PATH, "r", encoding="utf-8") as f:
    raw = f.read().strip()
assert raw.endswith("]"), "unexpected json tail"
with open(JSON_PATH, "w", encoding="utf-8") as f:
    f.write(raw[:-1].rstrip())
    f.write(",\n  ")
    f.write(json.dumps(entry, ensure_ascii=False, indent=2))
    f.write("\n]\n")

# 2) trench-log.md — insert row at top of Covered Stories table
row = (
    "| 2026-08-04 | Coldcard sweep wave 4 — ~1,816 BTC (~$114M) swept from 5,200+ "
    "addresses since Jul 30; Mar 2021 software-RNG seed bug + RBF twist | security | "
    "2026-08-03 | Post: " + TWEET_ID + ", via @intangiblecoins |\n"
)
with open(LOG_PATH, "r", encoding="utf-8") as f:
    lines = f.readlines()

# find header separator line of the Covered Stories table
sep_idx = None
for i, ln in enumerate(lines):
    if ln.strip().startswith("|------"):
        sep_idx = i
        break
assert sep_idx is not None, "table separator not found"
lines.insert(sep_idx + 1, row)

with open(LOG_PATH, "w", encoding="utf-8") as f:
    f.writelines(lines)

print("logged", TWEET_ID)
print("json entries:", raw.count('"id"'))
