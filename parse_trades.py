import re, sys
# Parse cast logs yaml-like output, decode TradeExecuted events
data = sys.stdin.read()
# Split into logs by "address:"
logs = data.split('- address:')
trade_topic = 'df4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3'
results = []
for log in logs:
    if trade_topic not in log:
        continue
    block = re.search(r'blockNumber: (\d+)', log)
    tx = re.search(r'transactionHash: (\S+)', log)
    d = re.search(r'data: (\S+)', log)
    # topics contain trader address as 2nd topic
    topics = re.findall(r'0x[0-9a-f]{64}', log)
    trader = topics[1][26:] if len(topics) > 1 else '?'
    results.append((block.group(1) if block else '?', trader, d.group(1) if d else '', tx.group(1)[:18] if tx else ''))
# sort by block
results.sort(key=lambda x: int(x[0]) if x[0].isdigit() else 0)
for b, t, d, tx in results[-25:]:
    print(f"blk {b} trader 0x{t} data {d} tx {tx}")
