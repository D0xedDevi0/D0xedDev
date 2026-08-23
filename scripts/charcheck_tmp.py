# -*- coding: utf-8 -*-
p1 = "🟦 SEC cancelled todays Reg Crypto vote. unforeseen scheduling issue. no new date.\n\nthe tokenization innovation exemption is delayed too — Wall Street + White House pushback.\n\nSenate already punted CLARITY to Sept 15. both branches stalling on crypto.\n\nfirst real crypto rulemaking, now on ice. NFA.\nhttps://www.coindesk.com/policy/2026/08/13/sec-cancels-long-awaited-proposal-of-reg-crypto-postponing-meeting-without-new-date"

p2 = "🟦 the establishment is gunning for prediction markets.\n\nJPMorgan debanked Polymarket (FT). Baltimore suing @Kalshi + @Polymarket, dragging Coinbase, Robinhood and Webull in as defendants.\n\nWashington court already told Kalshi to halt offerings.\n\nsame week Kalshi chases a $40B round. growing and gunned at. NFA.\nhttps://www.theblock.co/news/business/2026-08-13-baltimore-sues-kalshi-polymarket-roping-coinbase-robinhood-webull-into-fight-411746"

for name, p in [("P1", p1), ("P2", p2)]:
    units = len(p.encode("utf-16-le")) // 2
    has_apostrophe = "'" in p or "\u2019" in p
    print(f"{name}: {units} UTF-16 units, apostrophe={has_apostrophe}")
    print("----")
    print(p)
    print("====")
