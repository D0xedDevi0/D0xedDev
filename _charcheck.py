drafts = [
("D1 Coldcard wave 4",
 "Coldcard exploit: fourth sweep underway. ~1,816 BTC (~$114M) across 5,200+ addresses since Jul 30. Twist: attacker used replace-by-fee, so victims spotting their coins in the mempool can outbid and save them. Single-key seeds affected, multisig spared."),
("D2 Treasury divergence",
 "Corporate BTC treasuries are diverging. Strategy sold 1,638 BTC (~$105M) last week — holdings now 842,138 — and is tracking BTC's 200-week MA. Tom Lee's Bitmine bought 10,399 ETH (~$19M) and more stock. Two playbooks, opposite directions."),
("D3 CATE cat meta",
 "Solana's cat meta is ripping: CATE ~$50M mcap, ~$18M 24h volume after a 230x daily surge. Lore: Kabosu's owner posted a kitten video, community ran with it (\"Hiromi\" name unconfirmed). Not affiliated with Kabosu. The rotation has a new mascot."),
]
for name, text in drafts:
    print(f"{name}: {len(text)} chars {'OK' if len(text) <= 260 else 'TOO LONG'}")
