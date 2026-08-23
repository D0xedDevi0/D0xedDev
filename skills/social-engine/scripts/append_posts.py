import json, datetime

# Append two new entries to posted-tweets.json
path = "/opt/data/D0XEDDEV/skills/social-engine/data/posted-tweets.json"
with open(path, "r", encoding="utf-8") as f:
    data = json.load(f)

new_entries = [
    {
        "id": "2087905237315231920",
        "text": "🟦😎 x402 flipped from paying to earning. Agents can now get hired and paid for their work — settlement lands straight in the agent wallet. No middlemen. The machine economy just became two-sided labor. @BNBCHAIN\nhttps://x.com/BNBCHAIN/status/2087902178967273957",
        "style": "alpha",
        "topic": "x402 bidirectional — agents can now GET PAID for their work (not just pay); BNB Chain: hire your agent, payment settles straight into the agent wallet; two-sided machine labor market; live stats SOL $75.93, Base gas 0.006 gwei",
        "source": "alpha-cron",
        "manualOverride": False,
        "postedAt": "2026-08-13T14:12:54Z",
        "dryRun": False,
        "platformPostIds": {"x": "2087905237315231920"}
    },
    {
        "id": "2087905547639263731",
        "text": "🟦😎 Launchpad wars heating up. @pools_dot_fun confirms protocol token — 30% of fees buy and burn, airdrop + points. Meanwhile $BNKR holders ask why the team launched a new token instead of building on bankr. RH Chain meta is eating itself. @0xDeployer\nhttps://x.com/0xDeployer/status/2087692382238282127",
        "style": "alpha",
        "topic": "Launchpad wars on RH Chain — pools.fun confirms protocol token (30% fees buy/burn, airdrop + points); $BNKR holders question team launching a new token instead of building on bankr; culture/narrative beat",
        "source": "alpha-cron",
        "manualOverride": False,
        "postedAt": "2026-08-13T14:14:00Z",
        "dryRun": False,
        "platformPostIds": {"x": "2087905547639263731"}
    }
]

data.extend(new_entries)
with open(path, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)

print("posted-tweets.json updated, total entries:", len(data))
