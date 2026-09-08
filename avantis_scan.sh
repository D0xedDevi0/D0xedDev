#!/bin/bash
FROM=$((50928143-40000))
OUT=$(timeout 150 cast logs --from-block $FROM --address 0x44914408af82bC9983bbb330e3578E1105e11d4e -r https://mainnet.base.org 2>&1)
echo "total chars: ${#OUT}"
echo "event topics count: $(echo "$OUT" | grep -c '"topics"')"
echo "--- last event block refs ---"
echo "$OUT" | grep -oE '"blockNumber":"0x[0-9a-f]+"|"address":"0x44914408af82bC9983bbb330e3578E1105e11d4e"' | sort | uniq -c | head
