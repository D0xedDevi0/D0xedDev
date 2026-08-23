import json, datetime

path = "/opt/data/D0XEDDEV/skills/social-engine/data/posted-tweets.json"
with open(path) as f:
    data = json.load(f)

now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

entry1 = {
    "id": "2088268175905558885",
    "text": "\U0001f7e6 SEC cancelled todays Reg Crypto vote. unforeseen scheduling issue. no new date.\n\nthe tokenization innovation exemption is delayed too \u2014 Wall Street + White House pushback.\n\nSenate already punted CLARITY to Sept 15. both branches stalling on crypto.\n\nfirst real crypto rulemaking, now on ice. NFA.\nhttps://www.coindesk.com/policy/2026/08/13/sec-cancels-long-awaited-proposal-of-reg-crypto-postponing-meeting-without-new-date",
    "style": "alpha",
    "topic": "SEC cancelled todays Reg Crypto vote (unforeseen scheduling issue, no new date); tokenization innovation exemption also delayed (Wall Street + White House concerns); Senate already punted CLARITY to Sept 15 \u2014 both branches stalling on first real crypto rulemaking",
    "source": "alpha-cron",
    "manualOverride": False,
    "postedAt": now,
    "dryRun": False,
    "platformPostIds": {"x": "2088268175905558885"}
}

entry2 = {
    "id": "2088268402041483612",
    "text": "\U0001f7e6 the establishment is gunning for prediction markets.\n\nJPMorgan debanked Polymarket (FT). Baltimore suing @Kalshi + @Polymarket, dragging Coinbase, Robinhood and Webull in as defendants.\n\nWashington court already told Kalshi to halt offerings.\n\nsame week Kalshi chases a $40B round. growing and gunned at. NFA.\nhttps://www.theblock.co/news/business/2026-08-13-baltimore-sues-kalshi-polymarket-roping-coinbase-robinhood-webull-into-fight-411746",
    "style": "alpha",
    "topic": "Prediction markets under siege \u2014 JPMorgan debanked Polymarket (FT); Baltimore suing Kalshi + Polymarket, dragging Coinbase/Robinhood/Webull in as defendants; Washington court ordered Kalshi to halt offerings; same week Kalshi chases $40B round (Sequoia/Wellington)",
    "source": "alpha-cron",
    "manualOverride": False,
    "postedAt": now,
    "dryRun": False,
    "platformPostIds": {"x": "2088268402041483612"}
}

data.append(entry1)
data.append(entry2)

with open(path, "w") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)

print("Appended 2 entries. Total now:", len(data))
