#!/bin/bash
RPC=https://mainnet.base.org
addrs=$(awk '{print $2}' /tmp/from_addrs.txt | sort -u)
> /tmp/codesize.txt
for a in $addrs; do
  sz=$(cast codesize "$a" -r "$RPC" 2>/dev/null)
  echo "$a $sz" >> /tmp/codesize.txt
done
echo "=== from-address -> codesize (0 = EOA, >0 = contract) ==="
cat /tmp/codesize.txt
echo "=== contracts only ==="
grep -v ' 0$' /tmp/codesize.txt || echo "none"