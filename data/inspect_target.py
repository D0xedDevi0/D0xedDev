import re, collections

# Focus on the 0x2a11d0b00ed3fbcc4ab6d1549d07158aa65508cb account (ERC-7702 delegated, 96 events)
with open('/tmp/trading_logs.json') as f:
    txt = f.read()

parts = txt.split('- address: ')
entries = []
for p in parts[1:]:
    lines = p.splitlines()
    d = {'address': lines[0].strip(), 'tlist': []}
    for line in lines[1:]:
        ls = line.strip()
        if not ls:
            continue
        if ls.startswith('0x') and len(ls) == 66:
            d['tlist'].append(ls)
        elif ':' in ls:
            k, v = ls.split(':', 1)
            d[k.strip()] = v.strip()
    entries.append(d)

TARGET = '0x0000000000000000000000002a11d0b00ed3fbcc4ab6d1549d07158aa65508cb'
target_events = [e for e in entries if len(e.get('tlist', [])) >= 2 and e['tlist'][1] == TARGET]
print(f"TARGET ACCOUNT events: {len(target_events)}")

# Get full details of these events
for e in target_events:
    tops = e.get('tlist', [])
    # decode data: size of position etc.
    data = e.get('data', '')
    txh = e.get('transactionHash','')
    print(f"\ntx {txh[:18]} block {e.get('blockNumber')} sig {tops[0][:18]}")
    print(f"  data: {data[:160]}")

# Distinct transactions
txs = set(e.get('transactionHash') for e in target_events)
print(f"\nDistinct tx from target: {len(txs)}")
for t in list(txs)[:10]:
    print("  ", t)