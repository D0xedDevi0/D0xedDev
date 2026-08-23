#!/bin/bash
# Get from-addresses for recent txs and check if contract
RPC=https://mainnet.base.org
> /tmp/from_addrs.txt
while IFS= read -r tx; do
  frm=$(cast tx "$tx" -r "$RPC" --json 2>/dev/null | grep -o '"from": *"[^"]*"' | head -1 | cut -d'"' -f4)
  echo "$tx $frm" >> /tmp/from_addrs.txt
done < /tmp/recent_txs.txt
echo "done, count:"
wc -l /tmp/from_addrs.txt
cat /tmp/from_addrs.txt
