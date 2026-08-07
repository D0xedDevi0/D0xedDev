import json

# 1) Update posted-tweets.json
path = "/opt/data/D0XEDDEV/skills/social-engine/data/posted-tweets.json"
entry = {
    "id": "2084996485368992143",
    "text": "🟦😎 keyv + cacheable npm supply chain attack is live. Malicious preinstall hook harvests cloud/CI creds. Worm spread to 400+ packages. keyv alone: 127M weekly downloads. Trust no lockfile. intel: @PCMedicalist",
    "style": "alpha",
    "topic": "keyv + cacheable npm supply chain attack — preinstall credential worm, 400+ packages, keyv 127M weekly downloads",
    "source": "alpha-cron",
    "manualOverride": False,
    "postedAt": "2026-08-05T13:34:34.000Z",
    "dryRun": False,
    "platformPostIds": {"x": "2084996485368992143"},
}
with open(path) as f:
    data = json.load(f)
data.append(entry)
with open(path, "w") as f:
    json.dump(data, f, indent=2)
print("logged", len(data), "entries")

# 2) Update trench-log.md
path2 = "/opt/data/D0XEDDEV/trench-log.md"
row = "| 2026-08-05 | keyv + cacheable npm supply chain attack — maintainer GitHub account compromised, preinstall worm harvests cloud/CI creds, spread to 400+ packages; keyv alone 127M weekly downloads | security | 2026-08-04 | Post: 2084996485368992143, via PCM intel digest / Wiz + Socket |\n"
with open(path2) as f:
    content = f.read()
marker = "|------|-------|------|-------------|-------|\n"
idx = content.find(marker)
if idx != -1:
    content = content[: idx + len(marker)] + row + content[idx + len(marker):]
    with open(path2, "w") as f:
        f.write(content)
    print("trench-log updated")
else:
    print("marker not found")
