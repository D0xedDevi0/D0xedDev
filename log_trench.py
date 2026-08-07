#!/usr/bin/env python3
path = '/opt/data/D0XEDDEV/trench-log.md'
with open(path, 'rb') as f:
    raw = f.read()

# The file has null bytes (probably from previous writes). Insert rows after the table separator line.
rows = [
    '| 2026-08-07 | Base spot BTC volume — $8.4B July spot BTC trading, $4.2B (50%) settled on Base; live stats SOL $73.76, Base gas 0.006 gwei | alpha | 2026-08-07 | Post: 2085729761364730219, story 2085715756549820469 |',
    '| 2026-08-07 | Browser Use Cloud x402 — agents pay per task in USDC, no signup/API key, wallet is the account (Coinbase x Browser Use) | alpha | 2026-08-06 | Post: 2085730040768237642, story browser-use.com/posts/x402-launch (TRUNCATED post, needs repost) |',
]

text = raw.decode('utf-8', errors='replace')
sep = '|------|-------|------|-------------|-------|\n'
assert sep in text, 'separator not found'
insert_at = text.index(sep) + len(sep)
text = text[:insert_at] + '\n'.join(rows) + '\n' + text[insert_at:]

with open(path, 'wb') as f:
    f.write(text.encode('utf-8'))
print('inserted rows; new length', len(text))
