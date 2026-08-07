#!/usr/bin/env python3
p1 = '🟦 $8.4B in spot BTC trading in July. $4.2B settled on Base — half of all BTC spot volume onchain.\n\nBase gas: 0.006 gwei. SOL: $73.76. Machine economy running lean.\n\nvia @base https://x.com/base/status/2085715756549820469'
p2 = '🟦 Browser Use Cloud now takes x402. Agents pay per task in USDC — no signup, no credit card, no API key. Wallet is the account. Setup in 30s.\n\nThe web is going headless and agents are the customers.\n\nvia @browser_use @jessepollak https://browser-use.com/posts/x402-launch'
print('p1 UTF-16 units:', len(p1.encode('utf-16-le'))//2)
print('p2 UTF-16 units:', len(p2.encode('utf-16-le'))//2)
