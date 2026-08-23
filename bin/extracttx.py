import json
logs = json.load(open('/tmp/trading_logs.json'))
logs.sort(key=lambda x: int(x['blockNumber'], 16))
# unique tx hashes in order of appearance (most recent last)
seen = []
for e in logs:
    tx = e['transactionHash']
    if tx not in seen:
        seen.append(tx)
print(len(seen), "unique txs")
# print most recent 15 tx hashes with block
recent = logs[-40:]
seen_r = []
for e in reversed(recent):
    tx = e['transactionHash']
    if tx not in seen_r:
        seen_r.append(tx)
    if len(seen_r) >= 15:
        break
for tx in seen_r:
    print(tx)
