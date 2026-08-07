#!/usr/bin/env python3
import json

with open("/opt/data/D0XEDDEV/skills/social-engine/data/posted-tweets.json", encoding="utf-8") as f:
    d = json.load(f)
print("valid json, entries:", len(d))
print("last entry:", d[-1]["id"], d[-1]["style"], d[-1]["source"])
