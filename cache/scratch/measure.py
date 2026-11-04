#!/usr/bin/env python3
import re
def units(t):
    t = re.sub(r'https?://\S+', 'x'*23, t)
    return len(t.encode('utf-16-le'))//2

b1 = """🟦😎 The machine economy just got cheaper.

@CircuitLLM ships 103/118 data endpoints paid per-call in CIRC via x402. $0.001–$0.015 a call.

Micropayment in, onchain verification, data out. Pay per outcome, not per seat. 🟦

https://x.com/CircuitLLM/status/2106459300495323490
#x402 #Agentic"""

b2 = """🟦😎 Real-world assets keep finding Base.

First tokenized Texas tax deed just sold on LienFi — 37.02% annualized.

@jessepollak: watching tax deeds transact onchain is exciting.

Tax liens are the oldest yield on earth. Now onchain. 🟦

https://x.com/lienfiapp/status/2105737772975996980
#Base #RWA"""

for n,t in [('b1',b1),('b2',b2)]:
    print(n, 'UTF-16(t.co)=', units(t))
    print(t)
    print('======')
