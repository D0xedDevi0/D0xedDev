#!/bin/bash
# Scan Avantis MarketOrderInitiated events to find agent (smart-contract) wallets driving volume
RPC=https://mainnet.base.org
TRADING=0x44914408af82bC9983bbb330e3578E1105e11d4e
TOPIC=0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3
BN=$(cast block-number -r $RPC 2>/dev/null)
FROM=$((BN - 2400))
echo "block $FROM -> $BN (last ~2400 blocks)"
cast logs --json --from-block $FROM --to-block latest \
  --address $TRADING --topic0 $TOPIC -r $RPC 2>/dev/null \
  > /opt/data/D0XEDDEV/data/av_trades_$(date +%s).json
echo "done"
